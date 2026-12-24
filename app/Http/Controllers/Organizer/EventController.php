<?php

namespace App\Http\Controllers\Organizer;

use App\Enums\EventStatus;
use App\Enums\TicketStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Organizer\EventRequest;
use App\Models\Category;
use App\Models\Event;
use App\Models\Ticket;
use App\Models\Venue;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\View\View;

class EventController extends Controller
{
    public function index(Request $request): View
    {
        $query = Event::where('organizer_id', $request->user()->id)
            ->with(['category', 'venue'])
            ->withCount('ticketTypes');

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('q')) {
            $escaped = addcslashes(trim((string) $request->q), '%_\\');
            $query->where('title', 'like', "%{$escaped}%");
        }

        $events = $query->latest()->paginate(10)->withQueryString();

        return view('organizer.events.index', compact('events'));
    }

    public function create(): View
    {
        $categories = Category::all();
        $venues = Venue::all();

        return view('organizer.events.create', compact('categories', 'venues'));
    }

    public function store(EventRequest $request): RedirectResponse
    {
        $data = $request->validated();
        $data['organizer_id'] = $request->user()->id;
        $data['status'] = EventStatus::DRAFT;

        if ($request->hasFile('banner')) {
            $data['banner_path'] = $request->file('banner')->store('banners', 'public');
        }

        $event = Event::create($data);

        return redirect()->route('organizer.events.show', $event)
            ->with('success', 'Tạo sự kiện mới (Bản nháp) thành công. Hãy thêm các loại vé để mở bán.');
    }

    public function show(Event $event): View
    {
        $this->authorize('view', $event);

        $event->load([
            'category',
            'venue',
            'ticketTypes' => fn ($query) => $query->withCount('orderItems'),
        ]);

        $ticketTypeIds = $event->ticketTypes->pluck('id');
        $issuedTicketsCount = 0;
        $checkedInTicketsCount = 0;

        if ($ticketTypeIds->isNotEmpty()) {
            $issuedTicketsCount = Ticket::whereIn('status', [TicketStatus::VALID, TicketStatus::USED])
                ->whereHas('orderItem', fn ($q) => $q->whereIn('ticket_type_id', $ticketTypeIds))
                ->count();

            $checkedInTicketsCount = Ticket::where('status', TicketStatus::USED)
                ->whereHas('orderItem', fn ($q) => $q->whereIn('ticket_type_id', $ticketTypeIds))
                ->count();
        }

        return view('organizer.events.show', compact('event', 'issuedTicketsCount', 'checkedInTicketsCount'));
    }

    public function edit(Event $event): View
    {
        $this->authorize('update', $event);

        $categories = Category::all();
        $venues = Venue::all();

        return view('organizer.events.edit', compact('event', 'categories', 'venues'));
    }

    public function update(EventRequest $request, Event $event): RedirectResponse
    {
        $this->authorize('update', $event);

        $data = $request->validated();

        if ($request->hasFile('banner')) {
            if ($event->banner_path) {
                Storage::disk('public')->delete($event->banner_path);
            }
            $data['banner_path'] = $request->file('banner')->store('banners', 'public');
        }

        if ($event->isDraft() && $event->title !== $request->title) {
            $data['slug'] = Event::generateUniqueSlug($request->title, $event->id);
        }

        $event->update($data);

        return redirect()->route('organizer.events.show', $event)
            ->with('success', 'Cập nhật thông tin sự kiện thành công.');
    }

    public function destroy(Event $event): RedirectResponse
    {
        $this->authorize('delete', $event);

        $errorMessage = DB::transaction(function () use ($event): ?string {
            /** @var Event $lockedEvent */
            $lockedEvent = Event::where('id', $event->id)->lockForUpdate()->firstOrFail();

            if ($lockedEvent->hasEnded()) {
                return 'Không thể xóa sự kiện đã kết thúc để giữ nguyên lịch sử phục vụ thống kê và đối soát.';
            }

            if ($lockedEvent->hasOrders()) {
                return 'Sự kiện đã có người đặt vé nên không được phép xóa, chỉ cho phép hủy sự kiện.';
            }

            if (! $lockedEvent->isDraft()) {
                return 'Chỉ có thể xóa mềm sự kiện khi ở trạng thái Bản nháp và chưa phát sinh đơn hàng.';
            }

            $lockedEvent->delete();

            return null;
        });

        if ($errorMessage !== null) {
            return back()->with('error', $errorMessage);
        }

        return redirect()->route('organizer.events.index')
            ->with('success', 'Đã xóa mềm sự kiện bản nháp thành công.');
    }

    public function submit(Event $event): RedirectResponse
    {
        $this->authorize('submit', $event);

        if (! $event->canBeSubmitted()) {
            return back()->with('error', 'Sự kiện phải có ít nhất 01 loại vé và thời gian bắt đầu phải trong tương lai để gửi duyệt.');
        }

        $event->loadMissing(['venue', 'ticketTypes']);

        if ($event->venue) {
            $totalIssued = (int) $event->ticketTypes->sum('quantity');
            if ($totalIssued > $event->venue->capacity) {
                return back()->with(
                    'error',
                    "Tổng số lượng vé phát hành ({$totalIssued} vé) vượt quá sức chứa của địa điểm '{$event->venue->name}' ({$event->venue->capacity} chỗ)."
                );
            }
        }

        $conflict = Event::findVenueScheduleConflict($event->venue_id, $event->start_time, $event->end_time, $event->id);
        if ($conflict !== null) {
            return back()->with(
                'error',
                "Địa điểm tổ chức đã bị trùng lịch với sự kiện '{$conflict->title}'. Vui lòng điều chỉnh lại thời gian hoặc địa điểm."
            );
        }

        foreach ($event->ticketTypes as $ticketType) {
            if ($ticketType->sale_end->gt($event->end_time)) {
                return back()->with(
                    'error',
                    "Loại vé '{$ticketType->name}' có thời hạn kết thúc bán vượt quá thời gian kết thúc sự kiện."
                );
            }
        }

        $event->status = EventStatus::PENDING;
        $event->rejection_reason = null;
        $event->save();

        return back()->with('success', 'Đã gửi duyệt sự kiện thành công! Quản trị viên sẽ sớm xem xét và phê duyệt.');
    }

    public function withdraw(Event $event): RedirectResponse
    {
        $this->authorize('withdraw', $event);

        $event->status = EventStatus::DRAFT;
        $event->save();

        return back()->with('success', 'Đã thu hồi yêu cầu gửi duyệt. Sự kiện đã quay về Bản nháp để bạn chỉnh sửa.');
    }
}
