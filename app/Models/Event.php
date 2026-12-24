<?php

namespace App\Models;

use App\Enums\EventStatus;
use App\Exceptions\BusinessException;
use App\Support\TextFormatter;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class Event extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'organizer_id',
        'category_id',
        'venue_id',
        'title',
        'slug',
        'description',
        'banner_path',
        'start_time',
        'end_time',
        'status',
        'rejection_reason',
    ];

    protected function casts(): array
    {
        return [
            'start_time' => 'datetime',
            'end_time' => 'datetime',
            'status' => EventStatus::class,
        ];
    }

    protected static function boot()
    {
        parent::boot();

        static::creating(function (Event $event) {
            if (empty($event->slug)) {
                $event->slug = static::generateUniqueSlug($event->title);
            }
        });

        static::forceDeleting(function (Event $event): void {
            if ($event->hasOrders()) {
                throw new BusinessException("Không thể xóa vĩnh viễn sự kiện '{$event->title}' vì đã phát sinh lịch sử đơn hàng đối soát.");
            }

            if ($event->hasEnded()) {
                throw new BusinessException("Không thể xóa sự kiện '{$event->title}' vì sự kiện đã kết thúc, cần giữ nguyên lịch sử thống kê và đối soát.");
            }

            $event->ticketTypes()->get()->each->delete();

            if ($event->banner_path) {
                Storage::disk('public')->delete($event->banner_path);
            }
        });
    }

    public static function generateUniqueSlug(string $title, ?int $ignoreId = null): string
    {
        $baseSlug = Str::limit(Str::slug($title) ?: 'su-kien', 240, '');
        $slug = $baseSlug;
        $count = 1;

        while (static::withTrashed()->where('slug', $slug)->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))->exists()) {
            $slug = "{$baseSlug}-{$count}";
            $count++;
        }

        return $slug;
    }

    /**
     * Mô tả đã chia đoạn để hiển thị dễ đọc (chỉ thêm chỗ ngắt đoạn,
     * không thay đổi nội dung chữ).
     *
     * @return array<int, string>
     */
    protected function descriptionParagraphs(): Attribute
    {
        return Attribute::make(
            get: fn () => TextFormatter::paragraphs($this->description)
        );
    }

    // Relationships
    public function organizer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'organizer_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function venue(): BelongsTo
    {
        return $this->belongsTo(Venue::class);
    }

    public function ticketTypes(): HasMany
    {
        return $this->hasMany(TicketType::class);
    }

    // Scopes
    public function scopePublished(Builder $query): Builder
    {
        return $query->where('status', EventStatus::PUBLISHED);
    }

    public function scopeUpcoming(Builder $query): Builder
    {
        return $query->where('start_time', '>', now());
    }

    public function scopeNotEnded(Builder $query): Builder
    {
        return $query->where('end_time', '>', now());
    }

    public function scopeSearch(Builder $query, ?string $search): Builder
    {
        $trimmed = trim((string) $search);
        if ($trimmed === '') {
            return $query;
        }

        $escaped = addcslashes($trimmed, '%_\\');

        return $query->where(function (Builder $sub) use ($escaped) {
            $sub->where('title', 'like', "%{$escaped}%")
                ->orWhere('description', 'like', "%{$escaped}%")
                ->orWhereHas('venue', function (Builder $venueQuery) use ($escaped) {
                    $venueQuery->where('name', 'like', "%{$escaped}%")
                        ->orWhere('city', 'like', "%{$escaped}%");
                })
                ->orWhereHas('organizer', function (Builder $organizerQuery) use ($escaped) {
                    $organizerQuery->where('name', 'like', "%{$escaped}%");
                });
        });
    }

    /**
     * @param  array<int, EventStatus>|null  $statuses
     */
    public static function findVenueScheduleConflict(
        int $venueId,
        CarbonInterface|string $startTime,
        CarbonInterface|string $endTime,
        ?int $ignoreEventId = null,
        ?array $statuses = null
    ): ?self {
        $start = $startTime instanceof CarbonInterface ? $startTime : Carbon::parse($startTime);
        $end = $endTime instanceof CarbonInterface ? $endTime : Carbon::parse($endTime);
        $targetStatuses = $statuses ?? [EventStatus::PENDING, EventStatus::PUBLISHED];

        return static::query()
            ->where('venue_id', $venueId)
            ->whereIn('status', $targetStatuses)
            ->when($ignoreEventId, fn (Builder $q) => $q->where('id', '!=', $ignoreEventId))
            ->where('start_time', '<', $end)
            ->where('end_time', '>', $start)
            ->orderByRaw("CASE WHEN status = 'published' THEN 0 ELSE 1 END")
            ->first();
    }

    // Helper status methods
    public function isDraft(): bool
    {
        return $this->status === EventStatus::DRAFT;
    }

    public function isPending(): bool
    {
        return $this->status === EventStatus::PENDING;
    }

    public function isPublished(): bool
    {
        return $this->status === EventStatus::PUBLISHED;
    }

    public function isCancelled(): bool
    {
        return $this->status === EventStatus::CANCELLED;
    }

    public function hasEnded(): bool
    {
        return $this->end_time !== null && $this->end_time->lte(now());
    }

    public function hasSoldTickets(): bool
    {
        if ($this->relationLoaded('ticketTypes')) {
            return $this->ticketTypes->contains(fn (TicketType $type): bool => $type->sold > 0);
        }

        return $this->ticketTypes()->where('sold', '>', 0)->exists();
    }

    public function hasOrders(): bool
    {
        return OrderItem::whereHas('ticketType', fn (Builder $query) => $query->where('event_id', $this->id))->exists();
    }

    public function canBeSoftDeleted(): bool
    {
        return $this->isDraft() && ! $this->hasEnded() && ! $this->hasOrders();
    }

    public function canBeEdited(): bool
    {
        return $this->isDraft() || ($this->isPublished() && ! $this->hasEnded());
    }

    public function canBeSubmitted(): bool
    {
        if (! $this->isDraft() || $this->start_time <= now()) {
            return false;
        }

        if (array_key_exists('ticket_types_count', $this->getAttributes())) {
            return (int) $this->getAttribute('ticket_types_count') > 0;
        }

        if ($this->relationLoaded('ticketTypes')) {
            return $this->ticketTypes->isNotEmpty();
        }

        return $this->ticketTypes()->exists();
    }

    public function statusLabel(): string
    {
        return $this->status?->label() ?? '';
    }

    public function statusBadgeClass(): string
    {
        return $this->status?->badgeClass() ?? 'bg-secondary';
    }
}
