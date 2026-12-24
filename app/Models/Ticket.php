<?php

namespace App\Models;

use App\Enums\TicketStatus;
use App\Exceptions\BusinessException;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class Ticket extends Model
{
    use HasFactory;

    protected $fillable = [
        'order_item_id',
        'ticket_code',
        'qr_payload',
        'qr_signature',
        'status',
        'checked_in_at',
        'checked_in_by',
        'cancelled_at',
        'cancelled_by',
        'cancel_reason',
    ];

    protected function casts(): array
    {
        return [
            'status' => TicketStatus::class,
            'checked_in_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Ticket $ticket): void {
            if (empty($ticket->qr_payload)) {
                $ticket->qr_payload = static::buildQrPayload($ticket->ticket_code);
            }

            if (empty($ticket->qr_signature)) {
                $ticket->qr_signature = static::generateQrSignature($ticket->qr_payload);
            }
        });

        static::deleting(function (): void {
            throw new BusinessException('Không được phép xóa vật lý vé điện tử để giữ nguyên lịch sử giao dịch và soát vé.');
        });
    }

    public function getRouteKeyName(): string
    {
        return 'ticket_code';
    }

    public static function signTicketCode(string $ticketCode): string
    {
        $normalizedCode = mb_strtoupper(trim($ticketCode));
        $key = (string) config('app.key');
        if ($key === '') {
            throw new \RuntimeException('Chưa cấu hình APP_KEY để ký số mã vé.');
        }

        return hash_hmac('sha256', 'ticket:v2:'.$normalizedCode, $key);
    }

    public static function buildQrPayload(string $ticketCode): string
    {
        $normalizedCode = mb_strtoupper(trim($ticketCode));

        return json_encode([
            'v' => 2,
            'ticket_code' => $normalizedCode,
            'sig' => static::signTicketCode($normalizedCode),
        ], JSON_THROW_ON_ERROR);
    }

    public static function generateQrSignature(string $payload): string
    {
        $key = (string) config('app.key');
        if ($key === '') {
            throw new \RuntimeException('Chưa cấu hình APP_KEY để ký số mã vé.');
        }

        return hash_hmac('sha256', $payload, $key);
    }

    public function hasValidQrSignature(): bool
    {
        if ($this->isCancelled() || empty($this->qr_payload) || empty($this->qr_signature)) {
            return false;
        }

        return hash_equals(static::generateQrSignature($this->qr_payload), $this->qr_signature);
    }

    public static function generateUniqueTicketCode(): string
    {
        do {
            $code = 'TKT-'.strtoupper(Str::random(10));
        } while (static::where('ticket_code', $code)->exists());

        return $code;
    }

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(OrderItem::class);
    }

    public function checkedInBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'checked_in_by');
    }

    public function cancelledBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function isValid(): bool
    {
        return $this->status === TicketStatus::VALID;
    }

    public function isUsed(): bool
    {
        return $this->status === TicketStatus::USED;
    }

    public function isCancelled(): bool
    {
        return $this->status === TicketStatus::CANCELLED;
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
