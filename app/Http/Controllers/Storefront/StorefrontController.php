<?php

namespace App\Http\Controllers\Storefront;

use App\Enums\OrderStatus;
use App\Enums\TicketStatus;
use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Event;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Ticket;
use App\Models\Venue;
use App\Services\OrderService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\View\View;

class StorefrontController extends Controller
{
    /**
     * Display the storefront event listing with search, filtering, and sorting.
     */
    public function index(Request $request): View
    {
        $now = now();

        $query = Event::query()
            ->published()
            ->notEnded()
            ->whereHas('organizer', fn ($q) => $q->where('is_active', true))
            ->with(['category', 'venue'])
            ->withCount('ticketTypes')
            ->withCount([
                'ticketTypes as available_ticket_types_count' => fn ($q) => $q
                    ->where('is_active', true)
                    ->whereColumn('sold', '<', 'quantity')
                    ->where('sale_start', '<=', $now)
                    ->where('sale_end', '>=', $now),
            ])
            ->withMin('ticketTypes as min_price', 'price')
            ->withMin([
                'ticketTypes as active_min_price' => fn ($q) => $q
                    ->where('is_active', true)
                    ->whereColumn('sold', '<', 'quantity')
                    ->where('sale_start', '<=', $now)
                    ->where('sale_end', '>=', $now),
            ], 'price');

        if ($request->filled('q')) {
            $query->search($request->q);
        }

        if ($request->filled('category')) {
            $query->where('category_id', $request->category);
        }

        if ($request->filled('city')) {
            $query->whereHas('venue', function ($q) use ($request) {
                $q->where('city', $request->city);
            });
        }

        $from = $request->filled('from') ? (string) $request->input('from') : null;
        $to = $request->filled('to') ? (string) $request->input('to') : null;
        if ($from !== null && $to !== null && $from > $to) {
            [$from, $to] = [$to, $from];
        }

        if ($from !== null) {
            $query->whereDate('end_time', '>=', $from);
        }
        if ($to !== null) {
            $query->whereDate('start_time', '<=', $to);
        }

        $effectiveMinPriceSql = 'COALESCE('
            .'(SELECT MIN(price) FROM ticket_types WHERE ticket_types.event_id = events.id AND is_active = 1 AND sold < quantity AND sale_start <= ? AND sale_end >= ?), '
            .'(SELECT MIN(price) FROM ticket_types WHERE ticket_types.event_id = events.id)'
            .')';

        match ($request->sort) {
            'date_desc' => $query->orderBy('start_time', 'desc'),
            'price_asc' => $query
                ->orderByRaw('(SELECT COUNT(*) FROM ticket_types WHERE ticket_types.event_id = events.id) = 0 ASC')
                ->orderByRaw("{$effectiveMinPriceSql} ASC", [$now, $now]),
            'price_desc' => $query
                ->orderByRaw('(SELECT COUNT(*) FROM ticket_types WHERE ticket_types.event_id = events.id) = 0 ASC')
                ->orderByRaw("{$effectiveMinPriceSql} DESC", [$now, $now]),
            default => $query->orderBy('start_time', 'asc'),
        };

        $events = $query->paginate(9)->withQueryString();
        $categories = Category::orderBy('name')->get();
        $cities = Venue::whereHas('events', function ($q) {
            $q->published()
                ->notEnded()
                ->whereHas('organizer', fn ($oq) => $oq->where('is_active', true));
        })->distinct()->pluck('city')->sort();

        return view('storefront.index', compact('events', 'categories', 'cities'));
    }

    /**
     * Display event detail and ticket selection form.
     */
    public function show(Event $event, OrderService $orderService): View
    {
        $event->loadMissing('organizer');

        if (! $event->isPublished() || ($event->organizer && ! $event->organizer->is_active)) {
            abort(404, 'Sự kiện không tồn tại hoặc chưa được công khai.');
        }

        $orderService->expirePendingOrders(eventId: $event->id);

        $event->load(['category', 'venue', 'ticketTypes' => function ($q) {
            $q->orderBy('price', 'asc');
        }]);

        $heldQuantitiesByType = [];
        $existingPendingOrder = null;

        if (Auth::check()) {
            $userId = (int) Auth::id();
            $ticketTypeIds = $event->ticketTypes->pluck('id');

            if ($ticketTypeIds->isNotEmpty()) {
                $heldQuantitiesByType = OrderItem::whereIn('ticket_type_id', $ticketTypeIds)
                    ->whereHas('order', function ($query) use ($userId) {
                        $query->where('user_id', $userId)
                            ->whereIn('status', [OrderStatus::PAID, OrderStatus::PENDING]);
                    })
                    ->selectRaw('ticket_type_id, SUM(quantity) as total_qty')
                    ->groupBy('ticket_type_id')
                    ->pluck('total_qty', 'ticket_type_id')
                    ->map(fn ($qty): int => (int) $qty)
                    ->all();

                $cancelledByType = Ticket::where('tickets.status', TicketStatus::CANCELLED)
                    ->join('order_items', 'tickets.order_item_id', '=', 'order_items.id')
                    ->join('orders', 'order_items.order_id', '=', 'orders.id')
                    ->whereIn('order_items.ticket_type_id', $ticketTypeIds)
                    ->where('orders.user_id', $userId)
                    ->where('orders.status', OrderStatus::PAID->value)
                    ->selectRaw('order_items.ticket_type_id as ticket_type_id, COUNT(tickets.id) as cancelled_qty')
                    ->groupBy('order_items.ticket_type_id')
                    ->pluck('cancelled_qty', 'ticket_type_id');

                foreach ($cancelledByType as $typeId => $cancelledQty) {
                    if (isset($heldQuantitiesByType[$typeId])) {
                        $heldQuantitiesByType[$typeId] = max(0, $heldQuantitiesByType[$typeId] - (int) $cancelledQty);
                    }
                }

                $existingPendingOrder = Order::where('user_id', $userId)
                    ->where('status', OrderStatus::PENDING)
                    ->where(function ($query) {
                        $query->whereNull('expires_at')
                            ->orWhere('expires_at', '>=', now());
                    })
                    ->whereHas('orderItems', fn ($query) => $query->whereIn('ticket_type_id', $ticketTypeIds))
                    ->first();
            }
        }

        return view('storefront.show', compact('event', 'heldQuantitiesByType', 'existingPendingOrder'));
    }
}
