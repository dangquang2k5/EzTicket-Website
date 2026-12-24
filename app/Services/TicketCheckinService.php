<?php

namespace App\Services;

use App\Enums\TicketStatus;
use App\Exceptions\BusinessException;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class TicketCheckinService
{
    public const EARLY_CHECKIN_HOURS = 6;

    public function __construct(private readonly QrTicketService $qrTicketService) {}

    /**
     * Determine whether the provided input string is a JSON QR payload rather than a typed code.
     */
    public function isQrPayloadInput(string $ticketInput): bool
    {
        return str_starts_with(trim($ticketInput), '{');
    }

    /**
     * Verify and check-in a ticket from a hand-typed code or a scanned QR payload.
     *
     * @throws BusinessException
     */
    public function checkIn(
        User $organizer,
        string $ticketInput,
        ?int $selectedEventId = null,
        string $source = 'manual',
        bool $allowEarlyCheckin = false
    ): Ticket {
        [$ticketCode, $qrPayload] = $this->resolveTicketInput($ticketInput, $source);

        return DB::transaction(function () use ($organizer, $ticketCode, $qrPayload, $selectedEventId, $allowEarlyCheckin): Ticket {
            /** @var Ticket|null $ticket */
            $ticket = Ticket::with(['orderItem.order', 'orderItem.ticketType.event.venue', 'checkedInBy'])
                ->where('ticket_code', $ticketCode)
                ->lockForUpdate()
                ->first();

            if ($qrPayload !== null && ! $this->qrTicketService->hasValidEmbeddedSignature($qrPayload)) {
                throw new BusinessException('Chữ ký số bảo mật trong mã QR không hợp lệ hoặc bị thiếu. Vé này có thể đã bị chỉnh sửa hoặc làm giả.');
            }

            if (! $ticket) {
                throw new BusinessException("Mã vé '{$ticketCode}' không tồn tại trong hệ thống.");
            }

            if ($ticket->isCancelled()) {
                throw new BusinessException('Vé này đã bị hủy, mã QR đã bị vô hiệu hóa và không còn giá trị sử dụng.');
            }

            if ($qrPayload !== null && ! $this->qrTicketService->verifySignature($qrPayload, (string) $ticket->qr_signature)) {
                throw new BusinessException('Chữ ký số của mã QR không khớp với dữ liệu phát hành. Vé này có thể đã bị chỉnh sửa hoặc làm giả.');
            }

            $order = $ticket->orderItem?->order;
            $event = $ticket->orderItem?->ticketType?->event;

            if (! $order || ! $event) {
                throw new BusinessException('Không tìm thấy thông tin sự kiện hợp lệ cho vé này.');
            }

            if (! $order->isPaid()) {
                throw new BusinessException("Đơn hàng của vé này ({$order->order_code}) chưa hoàn tất thanh toán hoặc đã hoàn tiền (trạng thái: {$order->statusLabel()}).");
            }

            if ($event->organizer_id !== $organizer->id) {
                throw new BusinessException('Vé này không thuộc bất kỳ sự kiện nào do bạn quản lý.');
            }

            if ($selectedEventId !== null && $event->id !== $selectedEventId) {
                throw new BusinessException("Sai sự kiện! Vé này thuộc sự kiện '{$event->title}', không thuộc sự kiện đang được chọn để soát vé.");
            }

            if ($event->isCancelled() || $ticket->isCancelled()) {
                throw new BusinessException('Vé này đã bị hủy, không còn giá trị sử dụng.');
            }

            if (! $event->isPublished()) {
                throw new BusinessException("Sự kiện '{$event->title}' hiện chưa được công khai mở cổng soát vé.");
            }

            if ($event->hasEnded()) {
                $endedAt = $event->end_time?->format('H:i - d/m/Y') ?? '';
                throw new BusinessException("Sự kiện '{$event->title}' đã kết thúc ({$endedAt}), cổng soát vé đã đóng.");
            }

            if (! $allowEarlyCheckin && $event->start_time && now()->lt($event->start_time->copy()->subHours(self::EARLY_CHECKIN_HOURS))) {
                $openTime = $event->start_time->copy()->subHours(self::EARLY_CHECKIN_HOURS)->format('H:i - d/m/Y');
                throw new BusinessException("Chưa đến khung giờ mở cổng soát vé cho sự kiện '{$event->title}' (mở từ {$openTime}). Hãy bật tùy chọn 'Cho phép soát vé sớm' nếu muốn kiểm tra hoặc mở cổng sớm.");
            }

            if ($ticket->isUsed()) {
                $time = $ticket->checked_in_at?->format('H:i - d/m/Y') ?? 'trước đó';
                throw new BusinessException("Vé này đã được sử dụng (check-in) vào lúc {$time}.");
            }

            $ticket->status = TicketStatus::USED;
            $ticket->checked_in_at = now();
            $ticket->checked_in_by = $organizer->id;
            $ticket->save();
            $ticket->setRelation('checkedInBy', $organizer);

            return $ticket;
        });
    }

    /**
     * Accept either a typed ticket code or a scanned JSON QR payload.
     *
     * @return array{0: string, 1: string|null}
     *
     * @throws BusinessException
     */
    private function resolveTicketInput(string $ticketInput, string $source = 'manual'): array
    {
        $input = trim($ticketInput);

        if ($input === '') {
            throw new BusinessException('Vui lòng nhập mã vé hoặc quét mã QR cần soát.');
        }

        if (! str_starts_with($input, '{')) {
            if ($source === 'qr') {
                throw new BusinessException('Mã QR không đúng chuẩn vé điện tử ký số HMAC-SHA256 của hệ thống.');
            }

            return [mb_strtoupper($input), null];
        }

        $decoded = $this->qrTicketService->decodePayload($input);

        if ($decoded === null) {
            throw new BusinessException('Dữ liệu mã QR không hợp lệ. Vui lòng quét lại hoặc nhập mã vé dạng TKT-XXXXXXXXXX.');
        }

        return [mb_strtoupper($decoded['ticket_code']), $input];
    }
}
