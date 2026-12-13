<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\VenueRequest;
use App\Models\Venue;
use Illuminate\Http\RedirectResponse;
use Illuminate\View\View;

class VenueController extends Controller
{
    public function index(): View
    {
        $venues = Venue::withCount('events')
            ->withCount(['events as trashed_events_count' => fn ($q) => $q->onlyTrashed()])
            ->latest()
            ->paginate(10);

        return view('admin.venues.index', compact('venues'));
    }

    public function create(): View
    {
        $suggestedCities = $this->suggestedCities();

        return view('admin.venues.create', compact('suggestedCities'));
    }

    public function store(VenueRequest $request): RedirectResponse
    {
        Venue::create($request->validated());

        return redirect()->route('admin.venues.index')
            ->with('success', 'Thêm địa điểm tổ chức mới thành công.');
    }

    public function edit(Venue $venue): View
    {
        $suggestedCities = $this->suggestedCities();

        return view('admin.venues.edit', compact('venue', 'suggestedCities'));
    }

    public function update(VenueRequest $request, Venue $venue): RedirectResponse
    {
        $venue->update($request->validated());

        return redirect()->route('admin.venues.index')
            ->with('success', 'Cập nhật thông tin địa điểm thành công.');
    }

    public function destroy(Venue $venue): RedirectResponse
    {
        if ($venue->events()->exists()) {
            return back()->with('error', "Không thể xóa địa điểm '{$venue->name}' vì đang có sự kiện liên kết.");
        }

        if ($venue->events()->withTrashed()->exists()) {
            return back()->with('error', "Không thể xóa địa điểm '{$venue->name}' vì vẫn còn sự kiện đã xóa mềm đang tham chiếu trong thùng rác. Hãy dọn thùng rác sự kiện trước.");
        }

        $venue->delete();

        return redirect()->route('admin.venues.index')
            ->with('success', 'Đã xóa địa điểm thành công.');
    }

    /**
     * @return array<int, string>
     */
    private function suggestedCities(): array
    {
        $defaults = ['Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ', 'Quảng Ninh', 'Khánh Hòa', 'Lâm Đồng', 'Thừa Thiên Huế'];
        $existing = Venue::distinct()->pluck('city')->all();

        $merged = array_values(array_unique(array_merge($defaults, $existing)));
        sort($merged);

        return $merged;
    }
}
