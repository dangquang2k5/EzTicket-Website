<?php

namespace App\Http\Controllers\Admin;

use App\Enums\EventStatus;
use App\Enums\OrderStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\Order;
use App\Models\User;
use App\Services\OrderService;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function index(OrderService $orderService): View
    {
        $orderService->expireAllPendingOrders();

        $adminCount = User::where('role', UserRole::ADMIN)->count();
        $organizerCount = User::where('role', UserRole::ORGANIZER)->count();
        $customerCount = User::where('role', UserRole::CUSTOMER)->count();
        $totalUsers = $adminCount + $organizerCount + $customerCount;

        $draftEvents = Event::where('status', EventStatus::DRAFT)->count();
        $pendingEvents = Event::where('status', EventStatus::PENDING)->count();
        $publishedEvents = Event::where('status', EventStatus::PUBLISHED)->count();
        $cancelledEvents = Event::where('status', EventStatus::CANCELLED)->count();
        $totalEvents = $draftEvents + $pendingEvents + $publishedEvents + $cancelledEvents;

        $totalRevenue = (int) Order::whereIn('status', [OrderStatus::PAID, OrderStatus::REFUNDED])
            ->selectRaw('COALESCE(SUM(total_amount - refunded_amount), 0) as net_revenue')
            ->value('net_revenue');
        $totalPaidOrders = Order::where('status', OrderStatus::PAID)->count();

        $topEvents = Event::published()
            ->with(['category'])
            ->withSum('ticketTypes as total_sold', 'sold')
            ->orderByRaw('COALESCE((SELECT SUM(sold) FROM ticket_types WHERE ticket_types.event_id = events.id), 0) DESC')
            ->orderBy('id', 'asc')
            ->take(5)
            ->get();

        $reviewEvents = Event::where('status', EventStatus::PENDING)
            ->with(['organizer', 'category', 'venue'])
            ->latest()
            ->take(5)
            ->get();

        return view('admin.dashboard', compact(
            'totalUsers',
            'adminCount',
            'organizerCount',
            'customerCount',
            'totalEvents',
            'draftEvents',
            'pendingEvents',
            'publishedEvents',
            'cancelledEvents',
            'totalRevenue',
            'totalPaidOrders',
            'topEvents',
            'reviewEvents'
        ));
    }
}
