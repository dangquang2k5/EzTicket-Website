<?php

namespace App\Http\Controllers\Organizer;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organizer\TicketTypeRequest;
use App\Models\Event;
use App\Models\TicketType;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

class TicketTypeController extends Controller
{
    public function create(Event $event): View
    {
        $this->authorize('create', [TicketType::class, $event]);

        $event->loadMissing('venue');
        $existingIssued = (int) $event->ticketTypes()->sum('quantity');
        $venueCapacity = (int) ($event->venue?->capacity ?? 0);
        $remainingCapacity = max(0, $venueCapacity - $existingIssued);

        return view('organizer.ticket-types.create', compact('event', 'venueCapacity', 'remainingCapacity'));
    }

    public function store(TicketTypeRequest $request, Event $event): RedirectResponse
    {
        $this->authorize('create', [TicketType::class, $event]);

        $data = $request->validated();
        $data['event_id'] = $event->id;
        $data['sold'] = 0;

        TicketType::create($data);

        return redirect()->route('organizer.events.show', $event)
            ->with('success', 'Thêm loại vé mới thành công.');
    }

    public function edit(TicketType $ticketType): View
    {
        $this->authorize('update', $ticketType);

        return view('organizer.ticket-types.edit', compact('ticketType'));
    }

    public function update(TicketTypeRequest $request, TicketType $ticketType): RedirectResponse
    {
        $this->authorize('update', $ticketType);

        $ticketType->update($request->validated());

        return redirect()->route('organizer.events.show', $ticketType->event)
            ->with('success', 'Cập nhật thông tin loại vé thành công.');
    }

    public function destroy(TicketType $ticketType): RedirectResponse
    {
        $this->authorize('delete', $ticketType);

        $event = $ticketType->event;

        $errorMessage = DB::transaction(function () use ($ticketType): ?string {
            /** @var TicketType $lockedTicketType */
            $lockedTicketType = TicketType::where('id', $ticketType->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedTicketType->hasOrders()) {
                return 'Loại vé đã có người đặt nên không được phép xóa, chỉ cho phép ngừng bán.';
            }

            $lockedTicketType->delete();

            return null;
        });

        if ($errorMessage !== null) {
            return back()->with('error', $errorMessage);
        }

        return redirect()->route('organizer.events.show', $event)
            ->with('success', 'Đã xóa loại vé thành công.');
    }

    public function stopSale(TicketType $ticketType): RedirectResponse
    {
        $this->authorize('toggleSale', $ticketType);

        $alreadyStopped = DB::transaction(function () use ($ticketType): bool {
            /** @var TicketType $lockedTicketType */
            $lockedTicketType = TicketType::where('id', $ticketType->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (! $lockedTicketType->is_active) {
                return true;
            }

            $lockedTicketType->is_active = false;
            $lockedTicketType->save();

            return false;
        });

        if ($alreadyStopped) {
            return back()->with('warning', "Loại vé '{$ticketType->name}' hiện đã ở trạng thái ngừng bán.");
        }

        return back()->with('success', "Đã ngừng bán loại vé '{$ticketType->name}'. Khách hàng không thể đặt thêm, nhưng các vé đã mua trước đó vẫn có hiệu lực.");
    }

    public function reopenSale(TicketType $ticketType): RedirectResponse
    {
        $this->authorize('toggleSale', $ticketType);

        /** @var array{error: string|null, warning: string|null} $result */
        $result = DB::transaction(function () use ($ticketType): array {
            /** @var Event $lockedEvent */
            $lockedEvent = Event::with(['venue', 'organizer', 'ticketTypes'])
                ->where('id', $ticketType->event_id)
                ->lockForUpdate()
                ->firstOrFail();

            /** @var TicketType $lockedTicketType */
            $lockedTicketType = TicketType::where('id', $ticketType->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($lockedEvent->isCancelled()) {
                return ['error' => 'Không thể mở bán lại loại vé vì sự kiện đã bị hủy.', 'warning' => null];
            }

            if ($lockedEvent->hasEnded()) {
                return ['error' => 'Không thể mở bán lại loại vé vì sự kiện đã kết thúc.', 'warning' => null];
            }

            if ($lockedEvent->organizer && ! $lockedEvent->organizer->is_active) {
                return ['error' => 'Không thể mở bán lại loại vé khi tài khoản Ban tổ chức đang bị khóa.', 'warning' => null];
            }

            if ($lockedTicketType->remaining <= 0) {
                return ['error' => "Không thể mở bán lại loại vé '{$lockedTicketType->name}' vì đã bán hết số lượng vé phát hành.", 'warning' => null];
            }

            if ($lockedTicketType->sale_end === null || $lockedTicketType->sale_end->lte(now())) {
                return ['error' => "Không thể mở bán lại loại vé '{$lockedTicketType->name}' vì thời hạn kết thúc bán đã qua. Vui lòng cập nhật gia hạn thời gian bán trước.", 'warning' => null];
            }

            if ($lockedEvent->end_time && $lockedTicketType->sale_end->gt($lockedEvent->end_time)) {
                return ['error' => 'Thời gian kết thúc bán vé vượt quá thời điểm kết thúc sự kiện.', 'warning' => null];
            }

            if ($lockedEvent->venue) {
                $totalIssued = (int) $lockedEvent->ticketTypes->sum('quantity');
                if ($totalIssued > $lockedEvent->venue->capacity) {
                    return ['error' => "Tổng số lượng vé phát hành ({$totalIssued} vé) vượt quá sức chứa địa điểm ({$lockedEvent->venue->capacity} chỗ).", 'warning' => null];
                }
            }

            if ($lockedTicketType->is_active) {
                return ['error' => null, 'warning' => "Loại vé '{$lockedTicketType->name}' hiện vẫn đang được mở bán."];
            }

            $lockedTicketType->is_active = true;
            $lockedTicketType->save();

            return ['error' => null, 'warning' => null];
        });

        if ($result['error'] !== null) {
            return back()->with('error', $result['error']);
        }

        if ($result['warning'] !== null) {
            return back()->with('warning', $result['warning']);
        }

        return back()->with('success', "Đã mở bán lại loại vé '{$ticketType->name}' thành công.");
    }
}
