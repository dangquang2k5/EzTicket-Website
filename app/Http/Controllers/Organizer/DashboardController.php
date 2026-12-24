<?php

namespace App\Http\Controllers\Organizer;

use App\Enums\OrderStatus;
use App\Enums\TicketStatus;
use App\Http\Controllers\Controller;
use App\Models\Event;
use App\Models\OrderItem;
use App\Models\Ticket;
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

        $grossTickets = (int) OrderItem::whereHas('ticketType.event', function ($query) use ($organizer) {
            $query->where('organizer_id', $organizer->id);
        })->whereHas('order', function ($query) {
            $query->whereIn('status', [OrderStatus::PAID, OrderStatus::REFUNDED]);
        })->sum('quantity');

        $cancelledTickets = (int) Ticket::where('tickets.status', TicketStatus::CANCELLED)
            ->whereHas('orderItem.order', function ($query) {
                $query->whereIn('status', [OrderStatus::PAID, OrderStatus::REFUNDED]);
            })
            ->whereHas('orderItem.ticketType.event', function ($query) use ($organizer) {
                $query->where('organizer_id', $organizer->id);
            })
            ->count();

        $totalTicketsSold = max(0, $grossTickets - $cancelledTickets);

        $reservedTicketsCount = (int) OrderItem::whereHas('ticketType.event', function ($query) use ($organizer) {
            $query->where('organizer_id', $organizer->id);
        })->whereHas('order', function ($query) {
            $query->where('status', OrderStatus::PENDING);
        })->sum('quantity');

        $grossRevenue = (int) OrderItem::whereHas('ticketType.event', function ($query) use ($organizer) {
            $query->where('organizer_id', $organizer->id);
        })->whereHas('order', function ($query) {
            $query->whereIn('status', [OrderStatus::PAID, OrderStatus::REFUNDED]);
        })->sum('subtotal');

        $cancelledRevenue = (int) Ticket::where('tickets.status', TicketStatus::CANCELLED)
            ->join('order_items', 'tickets.order_item_id', '=', 'order_items.id')
            ->join('orders', 'order_items.order_id', '=', 'orders.id')
            ->join('ticket_types', 'order_items.ticket_type_id', '=', 'ticket_types.id')
            ->join('events', 'ticket_types.event_id', '=', 'events.id')
            ->where('events.organizer_id', $organizer->id)
            ->whereIn('orders.status', [OrderStatus::PAID->value, OrderStatus::REFUNDED->value])
            ->sum('order_items.unit_price');

        $totalRevenue = max(0, $grossRevenue - $cancelledRevenue);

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
