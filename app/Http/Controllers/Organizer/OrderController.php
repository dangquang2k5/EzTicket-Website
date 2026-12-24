<?php

namespace App\Http\Controllers\Organizer;

use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\Order;
use App\Services\OrderService;
use Illuminate\Http\Request;
use Illuminate\View\View;

class OrderController extends Controller
{
    public function index(Request $request, OrderService $orderService): View
    {
        $orderService->expireAllPendingOrders();

        $organizer = $request->user();

        $organizerEvents = Event::where('organizer_id', $organizer->id)
            ->orderByDesc('start_time')
            ->get(['id', 'title']);

        $query = Order::whereHas('orderItems.ticketType.event', function ($q) use ($organizer, $request) {
            $q->where('organizer_id', $organizer->id);
            if ($request->filled('event_id')) {
                $q->where('events.id', (int) $request->event_id);
            }
        })
            ->with(['orderItems.ticketType.event.venue'])
            ->latest();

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

        return view('organizer.orders.index', compact('orders', 'organizerEvents'));
    }

    public function show(Order $order, OrderService $orderService): View
    {
        $this->authorize('view', $order);

        $orderService->checkAndExpire($order);

        $order->load([
            'orderItems.ticketType.event.venue',
            'tickets.orderItem.ticketType',
            'tickets.checkedInBy',
            'tickets.cancelledBy',
        ]);

        return view('organizer.orders.show', compact('order'));
    }
}
