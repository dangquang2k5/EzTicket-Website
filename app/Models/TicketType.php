<?php

namespace App\Models;

use App\Exceptions\BusinessException;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TicketType extends Model
{
    use HasFactory;

    protected $attributes = [
        'is_active' => true,
    ];

    protected $fillable = [
        'event_id',
        'name',
        'zone',
        'description',
        'price',
        'quantity',
        'sold',
        'sale_start',
        'sale_end',
        'max_per_order',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'decimal:0',
            'quantity' => 'integer',
            'sold' => 'integer',
            'max_per_order' => 'integer',
            'sale_start' => 'datetime',
            'sale_end' => 'datetime',
            'is_active' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::deleting(function (TicketType $ticketType): void {
            if ($ticketType->hasOrders()) {
                throw new BusinessException("Loại vé '{$ticketType->name}' đã có người đặt nên không được phép xóa.");
            }
        });
    }

    // Accessor: remaining = quantity - sold
    protected function remaining(): Attribute
    {
        return Attribute::make(
            get: fn () => max(0, $this->quantity - $this->sold)
        );
    }

    public function hasOrders(): bool
    {
        return $this->sold > 0 || $this->orderItems()->exists();
    }

    public function isOnSale(): bool
    {
        if (! $this->is_active || ! $this->event) {
            return false;
        }

        $now = now();

        return $this->event->isPublished()
            && $this->event->end_time > $now
            && $now->gte($this->sale_start)
            && $now->lte($this->sale_end)
            && $this->remaining > 0;
    }

    public function event(): BelongsTo
    {
        return $this->belongsTo(Event::class);
    }

    public function orderItems(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }
}
