<?php

namespace App\Services;

use App\Enums\OrderStatus;
use App\Enums\TicketStatus;
use App\Exceptions\BusinessException;
use App\Models\Event;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Ticket;
use App\Models\TicketType;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class OrderService
{
    /**
     * Create an order with 15-minute reservation (or immediate confirmation for free 0 VND orders)
     * and pessimistic locking.
     *
     * @param  array<int, int>  $ticketQuantities
     * @param  array{customer_name?: string|null, customer_email?: string|null, customer_phone?: string|null}  $customerData
     *
     * @throws BusinessException
     */
    public function createOrder(User $user, Event $event, array $ticketQuantities, array $customerData): Order
    {
        if ($user->isAdmin()) {
            throw new BusinessException('Tài khoản Quản trị viên không dùng để đặt mua vé sự kiện.');
        }

        if ($event->organizer_id === $user->id) {
            throw new BusinessException('Ban tổ chức không thể tự đặt mua vé cho sự kiện do chính mình quản lý.');
        }

        $this->expirePendingOrders(eventId: $event->id);

        $event->loadMissing('organizer');
        if (! $event->isPublished() || $event->hasEnded() || ($event->organizer && ! $event->organizer->is_active)) {
            throw new BusinessException('Sự kiện này hiện không mở bán vé hoặc đã kết thúc.');
        }

        $quantities = [];
        foreach ($ticketQuantities as $ticketTypeId => $qty) {
            $intQty = (int) $qty;
            if ($intQty > 0) {
                $intId = (int) $ticketTypeId;
                $quantities[$intId] = ($quantities[$intId] ?? 0) + $intQty;
            }
        }

        if (empty($quantities)) {
            throw new BusinessException('Vui lòng chọn ít nhất một loại vé với số lượng lớn hơn 0.');
        }

        ksort($quantities, SORT_NUMERIC);

        return DB::transaction(function () use ($user, $event, $quantities, $customerData) {
            /** @var User $lockedUser */
            $lockedUser = User::where('id', $user->id)->lockForUpdate()->firstOrFail();

            if ($lockedUser->isAdmin() || ! $lockedUser->is_active) {
                throw new BusinessException('Tài khoản hiện không đủ điều kiện đặt mua vé sự kiện.');
            }

            /** @var Event|null $freshEvent */
            $freshEvent = Event::with('organizer')
                ->where('id', $event->id)
                ->first();

            if (! $freshEvent || ! $freshEvent->isPublished() || $freshEvent->hasEnded() || ($freshEvent->organizer && ! $freshEvent->organizer->is_active)) {
                throw new BusinessException('Sự kiện này hiện không mở bán vé hoặc đã kết thúc.');
            }

            if ($freshEvent->organizer_id === $user->id) {
                throw new BusinessException('Ban tổ chức không thể tự đặt mua vé cho sự kiện do chính mình quản lý.');
            }

            /** @var Order|null $existingPending */
            $existingPending = Order::where('user_id', $user->id)
                ->where('status', OrderStatus::PENDING)
                ->where(function ($query) {
                    $query->whereNull('expires_at')
                        ->orWhere('expires_at', '>=', now());
                })
                ->whereHas('orderItems.ticketType', function ($query) use ($freshEvent) {
                    $query->where('event_id', $freshEvent->id);
                })
                ->lockForUpdate()
                ->first();

            if ($existingPending) {
                throw new BusinessException("Bạn đang có đơn hàng chờ thanh toán ({$existingPending->order_code}) cho sự kiện này. Vui lòng hoàn tất thanh toán hoặc hủy đơn cũ trước khi đặt thêm.");
            }

            $totalAmount = 0;
            $itemsToCreate = [];

            foreach ($quantities as $ticketTypeId => $qty) {
                /** @var TicketType|null $ticketType */
                $ticketType = TicketType::where('id', $ticketTypeId)
                    ->where('event_id', $freshEvent->id)
                    ->lockForUpdate()
                    ->first();

                if (! $ticketType) {
                    throw new BusinessException('Loại vé không tồn tại hoặc không thuộc sự kiện này.');
                }

                if (! $ticketType->is_active) {
                    throw new BusinessException("Loại vé '{$ticketType->name}' hiện đã tạm ngừng bán.");
                }

                $now = now();
                if ($now->lt($ticketType->sale_start) || $now->gt($ticketType->sale_end)) {
                    throw new BusinessException("Loại vé '{$ticketType->name}' hiện nằm ngoài thời gian mở bán.");
                }

                if ($qty > $ticketType->max_per_order) {
                    throw new BusinessException("Số lượng vé '{$ticketType->name}' vượt quá giới hạn cho phép ({$ticketType->max_per_order} vé/tài khoản).");
                }

                $alreadyHeldOrPaid = (int) OrderItem::where('ticket_type_id', $ticketType->id)
                    ->whereHas('order', function ($query) use ($user) {
                        $query->where('user_id', $user->id)
                            ->whereIn('status', [OrderStatus::PAID, OrderStatus::PENDING]);
                    })
                    ->sum('quantity');

                $cancelledPaidTickets = (int) Ticket::where('status', TicketStatus::CANCELLED)
                    ->whereHas('orderItem', function ($query) use ($ticketType, $user) {
                        $query->where('ticket_type_id', $ticketType->id)
                            ->whereHas('order', function ($orderQuery) use ($user) {
                                $orderQuery->where('user_id', $user->id)
                                    ->where('status', OrderStatus::PAID);
                            });
                    })
                    ->count();

                $alreadyHeldOrPaid = max(0, $alreadyHeldOrPaid - $cancelledPaidTickets);

                if (($alreadyHeldOrPaid + $qty) > $ticketType->max_per_order) {
                    throw new BusinessException("Tổng số vé '{$ticketType->name}' của bạn vượt quá giới hạn tối đa {$ticketType->max_per_order} vé/tài khoản (bạn đã mua/giữ {$alreadyHeldOrPaid} vé).");
                }

                $remaining = $ticketType->quantity - $ticketType->sold;
                if ($remaining < $qty) {
                    throw new BusinessException("Loại vé '{$ticketType->name}' không còn đủ số lượng (còn lại: {$remaining} vé).");
                }

                $ticketType->increment('sold', $qty);

                $subtotal = $qty * $ticketType->price;
                $totalAmount += $subtotal;

                $itemsToCreate[] = [
                    'ticket_type_id' => $ticketType->id,
                    'quantity' => $qty,
                    'unit_price' => $ticketType->price,
                    'subtotal' => $subtotal,
                ];
            }

            $isFreeOrder = ((int) $totalAmount) === 0;

            $order = Order::create([
                'user_id' => $user->id,
                'order_code' => Order::generateUniqueOrderCode(),
                'customer_name' => $customerData['customer_name'] ?? $user->name,
                'customer_email' => $customerData['customer_email'] ?? $user->email,
                'customer_phone' => $customerData['customer_phone'] ?? $user->phone,
                'total_amount' => $totalAmount,
                'status' => $isFreeOrder ? OrderStatus::PAID : OrderStatus::PENDING,
                'payment_method' => $isFreeOrder ? 'free' : null,
                'paid_at' => $isFreeOrder ? now() : null,
                'expires_at' => $isFreeOrder ? null : now()->addMinutes(15),
            ]);

            $createdItems = [];
            foreach ($itemsToCreate as $itemData) {
                $itemData['order_id'] = $order->id;
                $createdItems[] = OrderItem::create($itemData);
            }

            if ($isFreeOrder) {
                $this->generateTicketsForItems($createdItems);
            }

            return $order;
        });
    }

    /**
     * Process mock payment for a pending order.
     *
     * @throws BusinessException
     */
    public function payOrder(Order $order, string $paymentMethod): Order
    {
        /** @var Order|null $paidOrder */
        $paidOrder = null;

        $expired = DB::transaction(function () use ($order, $paymentMethod, &$paidOrder): bool {
            /** @var Order $lockedOrder */
            $lockedOrder = Order::where('id', $order->id)->lockForUpdate()->firstOrFail();

            if (! $lockedOrder->isPending()) {
                throw new BusinessException('Đơn hàng không ở trạng thái chờ thanh toán.');
            }

            if ($lockedOrder->expires_at && now()->gt($lockedOrder->expires_at)) {
                $this->cancelOrder($lockedOrder);

                return true;
            }

            $lockedOrder->loadMissing('orderItems.ticketType.event.organizer');
            foreach ($lockedOrder->orderItems as $item) {
                $event = $item->ticketType?->event;
                if (! $event || $event->isCancelled() || ! $event->isPublished()) {
                    throw new BusinessException('Sự kiện của đơn hàng này đã bị hủy hoặc không còn mở bán.');
                }
                if ($event->hasEnded()) {
                    throw new BusinessException('Sự kiện của đơn hàng này đã kết thúc, không thể hoàn tất thanh toán.');
                }
                if ($event->organizer && ! $event->organizer->is_active) {
                    throw new BusinessException('Ban tổ chức của sự kiện này hiện đang bị tạm khóa hoạt động.');
                }
            }

            $effectiveMethod = ((int) $lockedOrder->total_amount) === 0 ? 'free' : $paymentMethod;

            $lockedOrder->status = OrderStatus::PAID;
            $lockedOrder->payment_method = $effectiveMethod;
            $lockedOrder->paid_at = now();
            $lockedOrder->expires_at = null;
            $lockedOrder->save();

            $this->generateTicketsForItems($lockedOrder->orderItems);

            $paidOrder = $lockedOrder;

            return false;
        });

        if ($expired) {
            throw new BusinessException('Đơn hàng đã hết thời gian giữ chỗ (15 phút) và đã tự động hủy.');
        }

        return $paidOrder;
    }

    /**
     * Issue unique signed tickets for each OrderItem.
     *
     * @param  iterable<int, OrderItem>  $items
     */
    private function generateTicketsForItems(iterable $items): void
    {
        foreach ($items as $item) {
            for ($i = 0; $i < $item->quantity; $i++) {
                $ticketCode = Ticket::generateUniqueTicketCode();
                $qrPayload = Ticket::buildQrPayload($ticketCode);

                Ticket::create([
                    'order_item_id' => $item->id,
                    'ticket_code' => $ticketCode,
                    'qr_payload' => $qrPayload,
                    'qr_signature' => Ticket::generateQrSignature($qrPayload),
                    'status' => TicketStatus::VALID,
                    'checked_in_at' => null,
                    'checked_in_by' => null,
                ]);
            }
        }
    }

    /**
     * Cancel a single unused e-ticket by Admin, invalidate its QR code, restore stock, and apply partial/full refund.
     *
     * @return array{ticket: Ticket, order: Order, refund_amount: int}
     *
     * @throws BusinessException
     */
    public function cancelTicket(Ticket $ticket, User $admin, string $reason): array
    {
        if (! $admin->isAdmin()) {
            throw new BusinessException('Chỉ Quản trị viên mới được phép hủy vé điện tử đã phát hành.');
        }

        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new BusinessException('Vui lòng nhập lý do hủy vé điện tử.');
        }

        return DB::transaction(function () use ($ticket, $admin, $cleanReason): array {
            /** @var Ticket $lockedTicket */
            $lockedTicket = Ticket::with(['orderItem.order', 'orderItem.ticketType.event'])
                ->where('id', $ticket->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedTicket->isUsed()) {
                throw new BusinessException("Không thể hủy vé '{$lockedTicket->ticket_code}' vì vé đã được sử dụng (check-in), cần giữ nguyên lịch sử soát vé.");
            }

            if ($lockedTicket->isCancelled()) {
                throw new BusinessException("Vé '{$lockedTicket->ticket_code}' đã ở trạng thái hủy trước đó.");
            }

            $orderItem = $lockedTicket->orderItem;
            $order = $orderItem?->order;
            $ticketType = $orderItem?->ticketType;

            if (! $orderItem || ! $order || ! $ticketType) {
                throw new BusinessException('Không tìm thấy dữ liệu đơn hàng hoặc loại vé liên kết với vé này.');
            }

            /** @var Order $lockedOrder */
            $lockedOrder = Order::where('id', $order->id)->lockForUpdate()->firstOrFail();

            if (! $lockedOrder->isPaid()) {
                throw new BusinessException("Đơn hàng '{$lockedOrder->order_code}' không ở trạng thái đã thanh toán để hủy vé lẻ.");
            }

            /** @var TicketType $lockedTicketType */
            $lockedTicketType = TicketType::where('id', $ticketType->id)->lockForUpdate()->firstOrFail();

            $now = now();

            $lockedTicket->status = TicketStatus::CANCELLED;
            $lockedTicket->qr_payload = null;
            $lockedTicket->qr_signature = null;
            $lockedTicket->cancelled_at = $now;
            $lockedTicket->cancelled_by = $admin->id;
            $lockedTicket->cancel_reason = $cleanReason;
            $lockedTicket->save();

            $lockedTicketType->sold = max(0, $lockedTicketType->sold - 1);
            $lockedTicketType->save();

            $isFreeOrder = ((int) $lockedOrder->total_amount) === 0 || $lockedOrder->payment_method === 'free';
            $eventEnded = $lockedTicketType->event?->hasEnded() ?? false;
            $unitPrice = max(0, (int) $orderItem->unit_price);
            $refundAmount = ($isFreeOrder || $eventEnded) ? 0 : min($unitPrice, $lockedOrder->refundableAmount());

            if ($refundAmount > 0) {
                $lockedOrder->refunded_amount = (int) $lockedOrder->refunded_amount + $refundAmount;
                $lockedOrder->refunded_at = $now;
                $lockedOrder->refund_reason = $cleanReason;
            }

            $hasRemainingNonCancelledTickets = Ticket::whereHas('orderItem', fn ($query) => $query->where('order_id', $lockedOrder->id))
                ->where('status', '!=', TicketStatus::CANCELLED)
                ->exists();

            if (! $hasRemainingNonCancelledTickets) {
                $lockedOrder->status = $isFreeOrder ? OrderStatus::CANCELLED : OrderStatus::REFUNDED;
                if (! $isFreeOrder && $lockedOrder->refunded_at === null) {
                    $lockedOrder->refunded_at = $now;
                    $lockedOrder->refund_reason = $cleanReason;
                }
            }

            $lockedOrder->save();

            return [
                'ticket' => $lockedTicket,
                'order' => $lockedOrder,
                'refund_amount' => $refundAmount,
            ];
        });
    }

    /**
     * Refund all unused (VALID) tickets of a paid order (full refund if no USED tickets, partial refund if some tickets were USED).
     *
     * @return array{order: Order, cancelled_tickets: int, used_tickets: int, refund_amount: int}
     *
     * @throws BusinessException
     */
    public function refundOrder(Order $order, User $admin, string $reason): array
    {
        if (! $admin->isAdmin()) {
            throw new BusinessException('Chỉ Quản trị viên mới được phép thực hiện nghiệp vụ hoàn tiền đơn hàng.');
        }

        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new BusinessException('Vui lòng nhập lý do hoàn tiền đơn hàng.');
        }

        return DB::transaction(function () use ($order, $admin, $cleanReason): array {
            /** @var Order $lockedOrder */
            $lockedOrder = Order::where('id', $order->id)->lockForUpdate()->firstOrFail();

            if (! $lockedOrder->isPaid()) {
                throw new BusinessException('Chỉ có thể xử lý hoàn tiền cho đơn hàng đang ở trạng thái đã thanh toán.');
            }

            $tickets = Ticket::whereHas('orderItem', fn ($query) => $query->where('order_id', $lockedOrder->id))
                ->with('orderItem.ticketType.event')
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            $validTickets = $tickets->filter(fn (Ticket $t): bool => $t->isValid());
            $usedCount = $tickets->filter(fn (Ticket $t): bool => $t->isUsed())->count();

            if ($validTickets->isEmpty()) {
                if ($usedCount > 0) {
                    throw new BusinessException('Không thể hoàn tiền vì toàn bộ vé trong đơn hàng đã được sử dụng (check-in).');
                }

                throw new BusinessException('Đơn hàng không còn vé hợp lệ nào chưa sử dụng để hoàn tiền.');
            }

            foreach ($validTickets as $checkTicket) {
                if ($checkTicket->orderItem?->ticketType?->event?->hasEnded()) {
                    throw new BusinessException('Không thể hoàn tiền cho đơn hàng của sự kiện đã kết thúc để bảo toàn số liệu đối soát.');
                }
            }

            $now = now();
            $restoreByTicketType = [];
            $rawRefund = 0;

            foreach ($validTickets as $validTicket) {
                $typeId = $validTicket->orderItem?->ticket_type_id;
                if ($typeId !== null) {
                    $restoreByTicketType[$typeId] = ($restoreByTicketType[$typeId] ?? 0) + 1;
                }
                $rawRefund += max(0, (int) ($validTicket->orderItem?->unit_price ?? 0));

                $validTicket->status = TicketStatus::CANCELLED;
                $validTicket->qr_payload = null;
                $validTicket->qr_signature = null;
                $validTicket->cancelled_at = $now;
                $validTicket->cancelled_by = $admin->id;
                $validTicket->cancel_reason = $cleanReason;
                $validTicket->save();
            }

            if (! empty($restoreByTicketType)) {
                ksort($restoreByTicketType, SORT_NUMERIC);

                $lockedTicketTypes = TicketType::whereIn('id', array_keys($restoreByTicketType))
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');

                foreach ($restoreByTicketType as $ticketTypeId => $qtyToRestore) {
                    /** @var TicketType|null $ticketType */
                    $ticketType = $lockedTicketTypes->get($ticketTypeId);
                    if ($ticketType) {
                        $ticketType->sold = max(0, $ticketType->sold - $qtyToRestore);
                        $ticketType->save();
                    }
                }
            }

            $isFreeOrder = ((int) $lockedOrder->total_amount) === 0 || $lockedOrder->payment_method === 'free';
            $refundAmount = $isFreeOrder ? 0 : min($rawRefund, $lockedOrder->refundableAmount());

            if ($refundAmount > 0) {
                $lockedOrder->refunded_amount = (int) $lockedOrder->refunded_amount + $refundAmount;
                $lockedOrder->refunded_at = $now;
                $lockedOrder->refund_reason = $cleanReason;
            }

            if ($usedCount === 0) {
                $lockedOrder->status = $isFreeOrder ? OrderStatus::CANCELLED : OrderStatus::REFUNDED;
                if (! $isFreeOrder && $lockedOrder->refunded_at === null) {
                    $lockedOrder->refunded_at = $now;
                    $lockedOrder->refund_reason = $cleanReason;
                }
            }

            $lockedOrder->save();

            return [
                'order' => $lockedOrder,
                'cancelled_tickets' => $validTickets->count(),
                'used_tickets' => $usedCount,
                'refund_amount' => $refundAmount,
            ];
        });
    }

    /**
     * Cancel a pending order and restore ticket quantities.
     *
     *
     * @throws BusinessException
     */
    public function cancelOrder(Order $order): Order
    {
        return DB::transaction(function () use ($order) {
            /** @var Order $lockedOrder */
            $lockedOrder = Order::where('id', $order->id)->lockForUpdate()->firstOrFail();

            if (! $lockedOrder->isPending()) {
                throw new BusinessException('Chỉ có thể hủy đơn hàng đang ở trạng thái chờ thanh toán.');
            }

            // Restore sold quantities in deterministic ID order and guard against unsigned underflow
            $restoreByTicketType = [];
            foreach ($lockedOrder->orderItems as $item) {
                $restoreByTicketType[$item->ticket_type_id] = ($restoreByTicketType[$item->ticket_type_id] ?? 0) + $item->quantity;
            }

            if (! empty($restoreByTicketType)) {
                ksort($restoreByTicketType, SORT_NUMERIC);

                $lockedTicketTypes = TicketType::whereIn('id', array_keys($restoreByTicketType))
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');

                foreach ($restoreByTicketType as $ticketTypeId => $quantityToRestore) {
                    /** @var TicketType|null $ticketType */
                    $ticketType = $lockedTicketTypes->get($ticketTypeId);
                    if ($ticketType) {
                        $ticketType->sold = max(0, $ticketType->sold - $quantityToRestore);
                        $ticketType->save();
                    }
                }
            }

            $lockedOrder->status = OrderStatus::CANCELLED;
            $lockedOrder->save();

            return $lockedOrder;
        });
    }

    /**
     * Lazy check: if an order is pending and expired, cancel it.
     */
    public function checkAndExpire(Order $order): void
    {
        if ($order->isPending() && $order->isExpired()) {
            $this->cancelOrder($order);
            $order->refresh();
        }
    }

    /**
     * Expire pending orders past their expiration time, optionally scoped by user or event.
     */
    public function expirePendingOrders(?int $userId = null, ?int $eventId = null): int
    {
        $expiredOrders = Order::where('status', OrderStatus::PENDING)
            ->where('expires_at', '<', now())
            ->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->when($eventId !== null, function ($query) use ($eventId) {
                $query->whereHas('orderItems.ticketType', function ($sub) use ($eventId) {
                    $sub->where('event_id', $eventId);
                });
            })
            ->orderBy('id')
            ->get();

        $count = 0;
        foreach ($expiredOrders as $order) {
            try {
                $this->cancelOrder($order);
                $count++;
            } catch (\Exception $e) {
                // Ignore if already processed concurrently
            }
        }

        return $count;
    }

    /**
     * Expire all pending orders past their expiration time.
     *
     * @return int Number of cancelled orders
     */
    public function expireAllPendingOrders(): int
    {
        return $this->expirePendingOrders();
    }
}
