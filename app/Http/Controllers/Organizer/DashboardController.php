<?php

namespace App\Http\Controllers\Organizer;

use App\Enums\OrderStatus;
use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\OrderItem;
use App\Services\OrderService;
use Illuminate\Http\Request;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function index(Request $request, OrderService $orderService): View
    {
        $orderService->expireAllPendingOrders();

        $organizer = $request->user();

        $totalEvents = Event::where('organizer_id', $organizer->id)->count();
        $publishedEvents = Event::where('organizer_id', $organizer->id)->published()->count();

        $totalTicketsSold = (int) OrderItem::whereHas('ticketType.event', function ($query) use ($organizer) {
            $query->where('organizer_id', $organizer->id);
        })->whereHas('order', function ($query) {
            $query->where('status', OrderStatus::PAID);
        })->sum('quantity');

        $reservedTicketsCount = (int) OrderItem::whereHas('ticketType.event', function ($query) use ($organizer) {
            $query->where('organizer_id', $organizer->id);
        })->whereHas('order', function ($query) {
            $query->where('status', OrderStatus::PENDING);
        })->sum('quantity');

        $totalRevenue = OrderItem::whereHas('ticketType.event', function ($query) use ($organizer) {
            $query->where('organizer_id', $organizer->id);
        })->whereHas('order', function ($query) {
            $query->where('status', OrderStatus::PAID);
        })->sum('subtotal');

        $recentEvents = Event::where('organizer_id', $organizer->id)
            ->with(['category', 'venue', 'ticketTypes'])
            ->withCount('ticketTypes')
            ->latest()
            ->take(6)
            ->get();

        return view('organizer.dashboard', compact(
            'totalEvents',
            'publishedEvents',
            'totalTicketsSold',
            'reservedTicketsCount',
            'totalRevenue',
            'recentEvents'
        ));
    }
}
