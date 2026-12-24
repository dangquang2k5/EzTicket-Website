<?php

namespace App\Http\Controllers\Admin;

use App\Enums\EventStatus;
use App\Enums\OrderStatus;
use App\Enums\TicketStatus;
use App\Exceptions\BusinessException;
use App\Http\Controllers\Controller;
use App\Mail\EventCancelledMail;
use App\Models\Event;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Ticket;
use App\Models\TicketType;
use App\Models\Venue;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\View\View;
use Throwable;

class EventController extends Controller
{
    public function index(Request $request): View
    {
        $showingTrash = $request->input('status') === 'trashed';

        $query = ($showingTrash ? Event::onlyTrashed() : Event::query())
            ->with(['organizer', 'category', 'venue'])
            ->withCount('ticketTypes')
            ->latest();

        if (! $showingTrash && $request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('q')) {
            $keyword = addcslashes(trim((string) $request->q), '%_\\');
            $query->where(function ($q) use ($keyword) {
                $q->where('title', 'like', "%{$keyword}%")
                    ->orWhereHas('organizer', fn ($sub) => $sub->where('name', 'like', "%{$keyword}%"));
            });
        }

        $events = $query->paginate(10)->withQueryString();
        $trashedCount = Event::onlyTrashed()->count();

        return view('admin.events.index', compact('events', 'trashedCount', 'showingTrash'));
    }

    public function show(Event $event): View
    {
        $event->load(['organizer', 'category', 'venue', 'ticketTypes']);

        return view('admin.events.show', compact('event'));
    }

    public function approve(Event $event): RedirectResponse
    {
        $this->authorize('approve', $event);

        $errorMessage = DB::transaction(function () use ($event): ?string {
            Venue::where('id', $event->venue_id)->lockForUpdate()->first();

            /** @var Event $lockedEvent */
            $lockedEvent = Event::with(['organizer', 'venue', 'ticketTypes'])
                ->where('id', $event->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $lockedEvent->isPending()) {
                return 'Sự kiện này không còn ở trạng thái chờ duyệt.';
            }

            if ($lockedEvent->hasEnded()) {
                return "Không thể phê duyệt sự kiện '{$lockedEvent->title}' vì thời gian diễn ra sự kiện đã kết thúc.";
            }

            if ($lockedEvent->organizer && (! $lockedEvent->organizer->is_active || ! $lockedEvent->organizer->isOrganizer())) {
                return 'Không thể phê duyệt sự kiện của tài khoản Ban tổ chức đang bị khóa hoặc đã bị hạ quyền.';
            }

            if ($lockedEvent->venue) {
                $totalIssued = (int) $lockedEvent->ticketTypes->sum('quantity');
                if ($totalIssued > $lockedEvent->venue->capacity) {
                    return "Không thể phê duyệt: tổng vé phát hành ({$totalIssued} vé) vượt quá sức chứa địa điểm '{$lockedEvent->venue->name}' ({$lockedEvent->venue->capacity} chỗ).";
                }
            }

            $conflict = Event::findVenueScheduleConflict(
                $lockedEvent->venue_id,
                $lockedEvent->start_time,
                $lockedEvent->end_time,
                $lockedEvent->id,
                [EventStatus::PUBLISHED]
            );

            if ($conflict !== null) {
                return "Không thể phê duyệt: địa điểm này đã có sự kiện công khai '{$conflict->title}' diễn ra trùng khung giờ.";
            }

            $lockedEvent->status = EventStatus::PUBLISHED;
            $lockedEvent->rejection_reason = null;
            $lockedEvent->save();

            return null;
        });

        if ($errorMessage !== null) {
            return back()->with('error', $errorMessage);
        }

        return back()->with('success', "Đã phê duyệt sự kiện '{$event->title}'. Sự kiện hiện đã được công khai trên hệ thống.");
    }

    public function reject(Request $request, Event $event): RedirectResponse
    {
        $this->authorize('reject', $event);

        $request->validate([
            'rejection_reason' => ['nullable', 'string', 'max:1000'],
        ]);

        $reason = trim((string) $request->input('rejection_reason', ''));
        if ($reason === '') {
            $reason = 'Sự kiện chưa đáp ứng yêu cầu kiểm duyệt của Ban quản trị. Vui lòng kiểm tra lại nội dung và cấu hình vé.';
        }

        $event->status = EventStatus::DRAFT;
        $event->rejection_reason = $reason;
        $event->save();

        return back()->with('warning', "Đã từ chối duyệt sự kiện '{$event->title}'. Trạng thái sự kiện đã quay về Bản nháp kèm lý do phản hồi.");
    }

    /**
     * Soft-delete a draft event that has no orders and has not ended.
     */
    public function destroy(Event $event): RedirectResponse
    {
        $this->authorize('delete', $event);

        $errorMessage = DB::transaction(function () use ($event): ?string {
            /** @var Event $lockedEvent */
            $lockedEvent = Event::where('id', $event->id)->lockForUpdate()->firstOrFail();

            if ($lockedEvent->hasEnded()) {
                return "Không thể xóa sự kiện '{$lockedEvent->title}' vì sự kiện đã kết thúc, cần giữ nguyên lịch sử thống kê và đối soát.";
            }

            if ($lockedEvent->hasOrders()) {
                return "Sự kiện '{$lockedEvent->title}' đã có người đặt vé nên không được phép xóa, chỉ cho phép hủy sự kiện.";
            }

            if (! $lockedEvent->isDraft()) {
                return 'Chỉ cho phép xóa mềm sự kiện ở trạng thái Bản nháp và chưa phát sinh đơn hàng.';
            }

            $lockedEvent->delete();

            return null;
        });

        if ($errorMessage !== null) {
            return back()->with('error', $errorMessage);
        }

        return redirect()->route('admin.events.index')
            ->with('success', "Đã chuyển sự kiện bản nháp '{$event->title}' vào thùng rác.");
    }

    /**
     * Cancel an event and cascade updates to pending orders, paid orders (refunded), and valid tickets.
     */
    public function cancel(Request $request, Event $event): RedirectResponse
    {
        $this->authorize('cancel', $event);

        $request->validate([
            'cancel_reason' => ['nullable', 'string', 'max:500'],
        ]);

        $reason = trim((string) $request->input('cancel_reason', ''));
        if ($reason === '') {
            $reason = 'Sự kiện bị hủy bởi Quản trị viên.';
        }

        $adminId = (int) $request->user()->id;

        /** @var Collection<int, Order> $refundedOrders */
        $refundedOrders = collect();

        /** @var array{already_cancelled: bool, ended: bool, cancelled_orders: int, refunded_orders: int, cancelled_tickets: int} $summary */
        $summary = DB::transaction(function () use ($event, $adminId, $reason, &$refundedOrders): array {
            /** @var Event $lockedEvent */
            $lockedEvent = Event::where('id', $event->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedEvent->isCancelled()) {
                return [
                    'already_cancelled' => true,
                    'ended' => false,
                    'cancelled_orders' => 0,
                    'refunded_orders' => 0,
                    'cancelled_tickets' => 0,
                ];
            }

            if ($lockedEvent->hasEnded()) {
                return [
                    'already_cancelled' => false,
                    'ended' => true,
                    'cancelled_orders' => 0,
                    'refunded_orders' => 0,
                    'cancelled_tickets' => 0,
                ];
            }

            $lockedEvent->status = EventStatus::CANCELLED;
            $lockedEvent->save();

            $ticketTypeIds = TicketType::where('event_id', $lockedEvent->id)
                ->orderBy('id')
                ->pluck('id');

            if ($ticketTypeIds->isEmpty()) {
                return [
                    'already_cancelled' => false,
                    'ended' => false,
                    'cancelled_orders' => 0,
                    'refunded_orders' => 0,
                    'cancelled_tickets' => 0,
                ];
            }

            $pendingOrders = Order::where('status', OrderStatus::PENDING)
                ->whereHas('orderItems', fn ($query) => $query->whereIn('ticket_type_id', $ticketTypeIds))
                ->with('orderItems')
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            $restoreByTicketType = [];

            foreach ($pendingOrders as $order) {
                foreach ($order->orderItems as $item) {
                    $restoreByTicketType[$item->ticket_type_id] = ($restoreByTicketType[$item->ticket_type_id] ?? 0) + $item->quantity;
                }

                $order->status = OrderStatus::CANCELLED;
                $order->save();
            }

            $validTickets = Ticket::where('status', TicketStatus::VALID)
                ->whereHas('orderItem', fn ($query) => $query->whereIn('ticket_type_id', $ticketTypeIds))
                ->with('orderItem')
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            $refundByOrderId = [];
            foreach ($validTickets as $validTicket) {
                $typeId = $validTicket->orderItem?->ticket_type_id;
                if ($typeId !== null) {
                    $restoreByTicketType[$typeId] = ($restoreByTicketType[$typeId] ?? 0) + 1;
                }

                $orderId = $validTicket->orderItem?->order_id;
                if ($orderId !== null) {
                    $refundByOrderId[$orderId] = ($refundByOrderId[$orderId] ?? 0) + max(0, (int) ($validTicket->orderItem?->unit_price ?? 0));
                }
            }

            $now = now();
            $cancelledTicketsCount = 0;
            foreach ($validTickets->pluck('id')->chunk(500) as $ticketIdChunk) {
                $cancelledTicketsCount += Ticket::whereIn('id', $ticketIdChunk)
                    ->update([
                        'status' => TicketStatus::CANCELLED->value,
                        'qr_payload' => null,
                        'qr_signature' => null,
                        'cancelled_at' => $now,
                        'cancelled_by' => $adminId,
                        'cancel_reason' => $reason,
                    ]);
            }

            $paidOrders = Order::where('status', OrderStatus::PAID)
                ->whereHas('orderItems', fn ($query) => $query->whereIn('ticket_type_id', $ticketTypeIds))
                ->with('orderItems.ticketType')
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            $refundedCount = 0;
            foreach ($paidOrders as $paidOrder) {
                $isFree = ((int) $paidOrder->total_amount) === 0 || $paidOrder->payment_method === 'free';
                $orderRefund = $isFree ? 0 : min((int) ($refundByOrderId[$paidOrder->id] ?? 0), $paidOrder->refundableAmount());

                $paidOrder->status = $isFree ? OrderStatus::CANCELLED : OrderStatus::REFUNDED;
                if (! $isFree) {
                    $paidOrder->refunded_amount = (int) $paidOrder->refunded_amount + $orderRefund;
                    $paidOrder->refunded_at = $now;
                    $paidOrder->refund_reason = $reason;
                    $refundedCount++;
                }
                $paidOrder->save();
            }

            $refundedOrders = $paidOrders;

            if (! empty($restoreByTicketType)) {
                ksort($restoreByTicketType);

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

            return [
                'already_cancelled' => false,
                'ended' => false,
                'cancelled_orders' => $pendingOrders->count(),
                'refunded_orders' => $refundedCount,
                'cancelled_tickets' => $cancelledTicketsCount,
            ];
        });

        if ($summary['ended']) {
            return back()->with('error', "Không thể hủy sự kiện '{$event->title}' vì sự kiện đã kết thúc, phải giữ nguyên lịch sử phục vụ thống kê và đối soát.");
        }

        if ($summary['already_cancelled']) {
            return back()->with('warning', "Sự kiện '{$event->title}' đã ở trạng thái hủy trước đó.");
        }

        $freshEvent = $event->fresh() ?? $event;
        foreach ($refundedOrders as $refundedOrder) {
            try {
                Mail::to($refundedOrder->customer_email)->send(new EventCancelledMail($refundedOrder, $freshEvent));
            } catch (Throwable $e) {
                report($e);
            }
        }

        $details = [];

        if ($summary['cancelled_orders'] > 0) {
            $details[] = "đã tự động hủy {$summary['cancelled_orders']} đơn chờ thanh toán";
        }

        if ($summary['refunded_orders'] > 0) {
            $details[] = "đã chuyển hoàn tiền & thông báo cho {$summary['refunded_orders']} đơn đã thanh toán";
        }

        if ($summary['cancelled_tickets'] > 0) {
            $details[] = "đã vô hiệu hóa {$summary['cancelled_tickets']} vé điện tử";
        }

        if (! empty($details)) {
            $suffix = ' ('.implode('; ', $details).').';

            return back()->with('success', "Đã hủy sự kiện '{$event->title}'{$suffix}");
        }

        return back()->with('success', "Đã hủy sự kiện '{$event->title}'.");
    }

    public function restore(int $id): RedirectResponse
    {
        $event = Event::onlyTrashed()->with(['venue', 'ticketTypes'])->findOrFail($id);

        if ($event->venue) {
            $totalIssued = (int) $event->ticketTypes->sum('quantity');
            if ($totalIssued > $event->venue->capacity) {
                return back()->with(
                    'error',
                    "Không thể khôi phục sự kiện '{$event->title}' vì tổng số vé phát hành ({$totalIssued} vé) vượt quá sức chứa hiện tại của địa điểm '{$event->venue->name}' ({$event->venue->capacity} chỗ)."
                );
            }
        }

        $event->status = EventStatus::DRAFT;
        $event->restore();
        $event->save();

        return back()->with('success', "Đã khôi phục sự kiện bản nháp '{$event->title}' từ thùng rác.");
    }

    public function forceDestroy(int $id): RedirectResponse
    {
        $event = Event::onlyTrashed()->findOrFail($id);

        if ($this->eventHasOrderItems($event->id)) {
            return back()->with(
                'error',
                "Không thể xóa vĩnh viễn sự kiện '{$event->title}' vì đã có lịch sử đơn hàng liên kết để đối soát tài chính."
            );
        }

        if ($event->hasEnded()) {
            return back()->with(
                'error',
                "Không thể xóa vĩnh viễn sự kiện '{$event->title}' vì sự kiện đã kết thúc, cần giữ nguyên lịch sử thống kê và đối soát."
            );
        }

        $title = $event->title;
        try {
            $event->forceDelete();
        } catch (BusinessException $e) {
            return back()->with('error', $e->getMessage());
        }

        return back()->with('success', "Đã xóa vĩnh viễn sự kiện '{$title}' và dọn sạch tệp đính kèm.");
    }

    public function emptyTrash(): RedirectResponse
    {
        $trashedEvents = Event::onlyTrashed()->get();
        $deletedCount = 0;
        $skippedCount = 0;

        foreach ($trashedEvents as $trashedEvent) {
            if ($this->eventHasOrderItems($trashedEvent->id) || $trashedEvent->hasEnded()) {
                $skippedCount++;

                continue;
            }

            try {
                $trashedEvent->forceDelete();
                $deletedCount++;
            } catch (BusinessException) {
                $skippedCount++;
            }
        }

        if ($skippedCount > 0) {
            return redirect()->route('admin.events.index')
                ->with('warning', "Đã xóa vĩnh viễn {$deletedCount} sự kiện; giữ lại {$skippedCount} sự kiện có lịch sử đơn hàng đối soát.");
        }

        return redirect()->route('admin.events.index')
            ->with('success', "Đã dọn sạch thùng rác ({$deletedCount} sự kiện đã xóa vĩnh viễn).");
    }

    private function eventHasOrderItems(int $eventId): bool
    {
        return OrderItem::whereHas('ticketType', fn ($query) => $query->where('event_id', $eventId))->exists();
    }
}
