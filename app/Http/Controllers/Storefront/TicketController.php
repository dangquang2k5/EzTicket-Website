<?php

namespace App\Http\Controllers\Storefront;

use App\Enums\OrderStatus;
use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Services\QrTicketService;
use App\Services\TicketPdfService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\View\View;

class TicketController extends Controller
{
    /**
     * Display a list of all tickets purchased by the authenticated customer.
     */
    public function index(Request $request, QrTicketService $qrTicketService): View
    {
        $tickets = Ticket::whereHas('orderItem.order', function ($query) use ($request) {
            $query->where('user_id', $request->user()->id)
                ->whereIn('status', [OrderStatus::PAID, OrderStatus::REFUNDED]);
        })
            ->with(['orderItem.order', 'orderItem.ticketType.event.venue'])
            ->latest()
            ->paginate(12);

        return view('storefront.tickets.index', compact('tickets', 'qrTicketService'));
    }

    /**
     * Download the dynamic PDF version of a purchased e-ticket.
     */
    public function downloadPdf(Ticket $ticket, TicketPdfService $ticketPdfService): Response|RedirectResponse
    {
        $ticket->loadMissing(['orderItem.order', 'orderItem.ticketType.event']);

        $order = $ticket->orderItem?->order;
        if (! $order) {
            abort(404, 'Không tìm thấy đơn hàng của vé này.');
        }

        $this->authorize('view', $order);

        if (! $order->isPaid() || $ticket->isCancelled() || $ticket->orderItem?->ticketType?->event?->isCancelled()) {
            return back()->with('error', 'Vé điện tử này đã bị hủy hiệu lực nên không thể tải bản in PDF.');
        }

        return $ticketPdfService->render($ticket)
            ->download($ticketPdfService->filenameFor($ticket));
    }
}
