<?php

namespace App\Models;

use App\Enums\OrderStatus;
use App\Exceptions\BusinessException;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Support\Str;

class Order extends Model
{
    use HasFactory;

    protected $attributes = [
        'refunded_amount' => 0,
    ];

    protected $fillable = [
        'user_id',
        'order_code',
        'customer_name',
        'customer_email',
        'customer_phone',
        'total_amount',
        'refunded_amount',
        'status',
        'payment_method',
        'paid_at',
        'refunded_at',
        'refund_reason',
        'expires_at',
    ];

    protected function casts(): array
    {
        return [
            'total_amount' => 'decimal:0',
            'refunded_amount' => 'decimal:0',
            'status' => OrderStatus::class,
            'paid_at' => 'datetime',
            'refunded_at' => 'datetime',
            'expires_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::deleting(function (): void {
            throw new BusinessException('Không được phép xóa vật lý đơn hàng đã phát sinh trong hệ thống.');
        });
    }

    public static function generateUniqueOrderCode(): string
    {
        do {
            $code = 'ORD-'.strtoupper(Str::random(8));
        } while (static::where('order_code', $code)->exists());

        return $code;
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function orderItems(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function tickets(): HasManyThrough
    {
        return $this->hasManyThrough(Ticket::class, OrderItem::class);
    }

    public function isPending(): bool
    {
        return $this->status === OrderStatus::PENDING;
    }

    public function isPaid(): bool
    {
        return $this->status === OrderStatus::PAID;
    }

    public function isCancelled(): bool
    {
        return $this->status === OrderStatus::CANCELLED;
    }

    public function isRefunded(): bool
    {
        return $this->status === OrderStatus::REFUNDED;
    }

    public function isPartiallyRefunded(): bool
    {
        return $this->isPaid()
            && (int) $this->refunded_amount > 0
            && (int) $this->refunded_amount < (int) $this->total_amount;
    }

    public function netAmount(): int
    {
        return max(0, (int) $this->total_amount - (int) $this->refunded_amount);
    }

    public function refundableAmount(): int
    {
        return max(0, (int) $this->total_amount - (int) $this->refunded_amount);
    }

    public function isExpired(): bool
    {
        return $this->isPending() && $this->expires_at && now()->gt($this->expires_at);
    }

    public function paymentMethodLabel(): string
    {
        return match ($this->payment_method) {
            'free' => 'Miễn phí (0 đ)',
            'bank_transfer' => 'Chuyển khoản ngân hàng',
            'momo' => 'Ví điện tử MoMo',
            'card' => 'Thẻ quốc tế Visa / MasterCard',
            default => strtoupper((string) ($this->payment_method ?: 'MOCK')),
        };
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
