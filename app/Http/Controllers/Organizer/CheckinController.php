<?php

namespace App\Http\Controllers\Organizer;

use App\Enums\TicketStatus;
use App\Exceptions\BusinessException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Organizer\CheckinRequest;
use App\Models\Event;
use App\Services\TicketCheckinService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

class CheckinController extends Controller
{
    public function form(Request $request): View
    {
        $organizer = $request->user();

        $checkinEvents = Event::where('organizer_id', $organizer->id)
            ->published()
            ->notEnded()
            ->orderBy('start_time')
            ->get();

        $rawSelectedId = $request->filled('event_id')
            ? (int) $request->query('event_id')
            : (session('last_checkin_event_id') ? (int) session('last_checkin_event_id') : null);

        $selectedEventId = ($rawSelectedId !== null && $checkinEvents->contains('id', $rawSelectedId))
            ? $rawSelectedId
            : null;

        $allowEarlyCheckin = (bool) session('last_allow_early_checkin', false);
        $eventStats = $this->buildBulkEventCheckinStats($checkinEvents->pluck('id'));

        return view('organizer.checkin.form', compact('checkinEvents', 'selectedEventId', 'allowEarlyCheckin', 'eventStats'));
    }

    public function store(CheckinRequest $request, TicketCheckinService $checkinService): RedirectResponse|JsonResponse
    {
        $ticketInput = trim((string) $request->input('ticket_code'));
        $selectedEventId = $request->filled('event_id') ? (int) $request->input('event_id') : null;
        $source = (string) $request->input('checkin_source', 'manual');
        $allowEarlyCheckin = $request->boolean('allow_early_checkin');

        if ($selectedEventId !== null) {
            $request->session()->put('last_checkin_event_id', $selectedEventId);
        } else {
            $request->session()->forget('last_checkin_event_id');
        }

        $request->session()->put('last_allow_early_checkin', $allowEarlyCheckin);

        try {
            $verifiedViaQr = $checkinService->isQrPayloadInput($ticketInput);

            $ticket = $checkinService->checkIn(
                $request->user(),
                $ticketInput,
                $selectedEventId,
                $source,
                $allowEarlyCheckin
            );

            $item = $ticket->orderItem;
            $order = $item->order;
            $ticketType = $item->ticketType;
            $event = $ticketType->event;

            $ticketSummary = [
                'ticket_code' => $ticket->ticket_code,
                'event_id' => $event->id,
                'event_title' => $event->title,
                'ticket_type_name' => $ticketType->name,
                'zone' => $ticketType->zone,
                'customer_name' => $order->customer_name,
                'customer_phone' => $order->customer_phone,
                'checked_in_at' => $ticket->checked_in_at?->format('H:i:s - d/m/Y'),
                'checked_in_by' => $ticket->checkedInBy?->name ?? $request->user()->name,
                'qr_signature_valid' => $verifiedViaQr && $ticket->hasValidQrSignature(),
                'order_code' => $order->order_code,
            ];

            if ($request->expectsJson()) {
                return response()->json([
                    'ok' => true,
                    'message' => "Soát vé THÀNH CÔNG! Vé '{$ticket->ticket_code}' hợp lệ.",
                    'ticket' => $ticketSummary,
                    'stats' => $this->buildEventCheckinStats($event->id),
                ]);
            }

            return back()->with('success_ticket', $ticketSummary)
                ->with('success', "Soát vé THÀNH CÔNG! Vé '{$ticket->ticket_code}' hợp lệ.");
        } catch (BusinessException $e) {
            if ($request->expectsJson()) {
                return response()->json([
                    'ok' => false,
                    'message' => $e->getMessage(),
                ], 422);
            }

            $redirect = back()->with('error', $e->getMessage());

            return str_starts_with($ticketInput, '{')
                ? $redirect
                : $redirect->withInput();
        }
    }

    /**
     * @param  Collection<int, int>  $eventIds
     * @return array<int, array{checked_in: int, total_valid_and_used: int}>
     */
    private function buildBulkEventCheckinStats(Collection $eventIds): array
    {
        if ($eventIds->isEmpty()) {
            return [];
        }

        $stats = [];
        foreach ($eventIds as $id) {
            $stats[(int) $id] = [
                'checked_in' => 0,
                'total_valid_and_used' => 0,
            ];
        }

        $rows = DB::table('tickets')
            ->join('order_items', 'tickets.order_item_id', '=', 'order_items.id')
            ->join('ticket_types', 'order_items.ticket_type_id', '=', 'ticket_types.id')
            ->whereIn('ticket_types.event_id', $eventIds->all())
            ->whereIn('tickets.status', [TicketStatus::VALID->value, TicketStatus::USED->value])
            ->selectRaw('ticket_types.event_id as event_id, COUNT(*) as total_count, SUM(CASE WHEN tickets.status = ? THEN 1 ELSE 0 END) as used_count', [TicketStatus::USED->value])
            ->groupBy('ticket_types.event_id')
            ->get();

        foreach ($rows as $row) {
            $stats[(int) $row->event_id] = [
                'checked_in' => (int) $row->used_count,
                'total_valid_and_used' => (int) $row->total_count,
            ];
        }

        return $stats;
    }

    /**
     * @return array{checked_in: int, total_valid_and_used: int}
     */
    private function buildEventCheckinStats(int $eventId): array
    {
        $bulk = $this->buildBulkEventCheckinStats(collect([$eventId]));

        return $bulk[$eventId] ?? [
            'checked_in' => 0,
            'total_valid_and_used' => 0,
        ];
    }
}
