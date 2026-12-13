<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Services\OrderService;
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
            'tickets.orderItem.ticketType',
            'tickets.checkedInBy',
        ]);

        return view('admin.orders.show', compact('order'));
    }
}
