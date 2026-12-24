<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\BusinessException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\CancelTicketRequest;
use App\Http\Requests\Admin\RefundOrderRequest;
use App\Models\Order;
use App\Models\Ticket;
use App\Services\OrderService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class OrderController extends Controller
{
    public function index(Request $request, OrderService $orderService): View
    {
        $orderService->expireAllPendingOrders();

        $query = Order::with(['user', 'orderItems.ticketType.event.venue'])->latest();

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('q')) {
            $keyword = addcslashes(trim((string) $request->q), '%_\\');
            $query->where(function ($q) use ($keyword) {
                $q->where('order_code', 'like', "%{$keyword}%")
                    ->orWhere('customer_name', 'like', "%{$keyword}%")
                    ->orWhere('customer_email', 'like', "%{$keyword}%")
                    ->orWhere('customer_phone', 'like', "%{$keyword}%");
            });
        }

        $orders = $query->paginate(10)->withQueryString();

        return view('admin.orders.index', compact('orders'));
    }

    public function show(Order $order, OrderService $orderService): View
    {
        $orderService->checkAndExpire($order);

        $order->load([
            'user',
            'orderItems.ticketType.event.venue',
            'tickets.orderItem.ticketType.event',
            'tickets.checkedInBy',
            'tickets.cancelledBy',
        ]);

        return view('admin.orders.show', compact('order'));
    }

    public function cancel(Order $order, OrderService $orderService): RedirectResponse
    {
        $this->authorize('cancel', $order);

        try {
            $orderService->cancelOrder($order);

            return redirect()->route('admin.orders.show', $order->order_code)
                ->with('success', "Đã hủy đơn hàng chờ thanh toán '{$order->order_code}' và hoàn trả số lượng vé đang giữ chỗ.");
        } catch (BusinessException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function refund(RefundOrderRequest $request, Order $order, OrderService $orderService): RedirectResponse
    {
        $this->authorize('refund', $order);

        try {
            $result = $orderService->refundOrder($order, $request->user(), $request->validated('refund_reason'));
            $formattedAmount = number_format($result['refund_amount'], 0, ',', '.');

            $message = $result['used_tickets'] > 0
                ? "Đã hủy {$result['cancelled_tickets']} vé chưa sử dụng và hoàn tiền một phần ({$formattedAmount} đ) cho đơn '{$order->order_code}'. Giữ nguyên {$result['used_tickets']} vé đã check-in."
                : "Đã hoàn tiền toàn phần ({$formattedAmount} đ) và vô hiệu hóa {$result['cancelled_tickets']} vé điện tử của đơn '{$order->order_code}'.";

            return redirect()->route('admin.orders.show', $order->order_code)
                ->with('success', $message);
        } catch (BusinessException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function cancelTicket(CancelTicketRequest $request, Ticket $ticket, OrderService $orderService): RedirectResponse
    {
        $this->authorize('cancel', $ticket);

        try {
            $result = $orderService->cancelTicket($ticket, $request->user(), $request->validated('cancel_reason'));
            $orderCode = $result['order']->order_code;
            $refundNote = $result['refund_amount'] > 0
                ? ' và ghi nhận hoàn tiền '.number_format($result['refund_amount'], 0, ',', '.').' đ'
                : '';

            return redirect()->route('admin.orders.show', $orderCode)
                ->with('success', "Đã hủy vé '{$ticket->ticket_code}', vô hiệu hóa mã QR{$refundNote}.");
        } catch (BusinessException $e) {
            return back()->with('error', $e->getMessage());
        }
    }
}
