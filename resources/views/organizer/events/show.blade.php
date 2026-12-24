@extends('layouts.panel')

@section('title', $event->title)
@section('page_title', 'Chi Tiết Sự Kiện & Quản Lý Loại Vé')

@section('content')
<!-- Header Action Bar -->
<div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
    <div>
        <a href="{{ route('organizer.events.index') }}" class="btn btn-sm btn-outline-secondary mb-1">
            <i class="bi bi-arrow-left me-1"></i> Danh sách sự kiện
        </a>
        <h4 class="fw-bold mb-0 text-dark">{{ $event->title }}</h4>
    </div>

    <div class="d-flex gap-2 align-items-center flex-wrap">
        <span class="badge {{ $event->statusBadgeClass() }} fs-6 px-3 py-2">
            {{ $event->statusLabel() }}
        </span>

        @if ($event->isPublished())
            <a href="{{ route('organizer.orders.index', ['event_id' => $event->id]) }}" class="btn btn-sm btn-outline-dark">
                <i class="bi bi-receipt me-1"></i> Đơn hàng sự kiện
            </a>
            <a href="{{ route('organizer.checkin.form', ['event_id' => $event->id]) }}" class="btn btn-sm btn-outline-info">
                <i class="bi bi-qr-code-scan me-1"></i> Soát vé ({{ $checkedInTicketsCount ?? 0 }}/{{ $issuedTicketsCount ?? 0 }})
            </a>
        @endif

        @if ($event->canBeEdited())
            <a href="{{ route('organizer.events.edit', $event) }}" class="btn btn-sm btn-outline-primary">
                <i class="bi bi-pencil me-1"></i> Sửa sự kiện
            </a>
        @endif

        @if ($event->isPending())
            <form method="POST" action="{{ route('organizer.events.withdraw', $event) }}" onsubmit="return confirm('Bạn muốn thu hồi yêu cầu gửi duyệt để quay về Bản nháp chỉnh sửa?');">
                @csrf
                <button type="submit" class="btn btn-sm btn-warning text-dark fw-semibold">
                    <i class="bi bi-arrow-counterclockwise me-1"></i> Thu hồi về Bản nháp
                </button>
            </form>
        @endif

        @if ($event->isDraft())
            @if ($event->canBeSubmitted())
                <form method="POST" action="{{ route('organizer.events.submit', $event) }}" onsubmit="return confirm('Bạn có chắc chắn muốn gửi duyệt sự kiện này đến Ban Quản Trị?');">
                    @csrf
                    <button type="submit" class="btn btn-sm btn-success">
                        <i class="bi bi-send-check me-1"></i> Gửi duyệt sự kiện
                    </button>
                </form>
            @else
                <button class="btn btn-sm btn-secondary" disabled title="Cần ít nhất 01 loại vé và thời gian bắt đầu ở tương lai để gửi duyệt">
                    <i class="bi bi-send me-1"></i> Chưa đủ điều kiện gửi duyệt
                </button>
            @endif

            @if ($event->canBeSoftDeleted())
                <form method="POST" action="{{ route('organizer.events.destroy', $event) }}" onsubmit="return confirm('Bạn có chắc chắn muốn xóa mềm bản nháp sự kiện này?');">
                    @csrf
                    @method('DELETE')
                    <button type="submit" class="btn btn-sm btn-outline-danger">
                        <i class="bi bi-trash me-1"></i> Xóa bản nháp
                    </button>
                </form>
            @endif
        @endif
    </div>
</div>

@if ($event->isDraft() && $event->rejection_reason)
    <div class="alert alert-warning border-warning shadow-sm d-flex align-items-start gap-3 mb-4" role="alert">
        <i class="bi bi-exclamation-triangle-fill fs-4 text-warning"></i>
        <div>
            <div class="fw-bold text-dark">Sự kiện đã bị Ban quản trị từ chối phê duyệt:</div>
            <div class="small text-dark mt-1">{{ $event->rejection_reason }}</div>
            <div class="small text-muted mt-1">Vui lòng cập nhật lại thông tin sự kiện / loại vé rồi bấm <strong>Gửi duyệt sự kiện</strong> lại.</div>
        </div>
    </div>
@endif

<div class="row g-4 mb-4">
    <!-- Left Column: Event Overview -->
    <div class="col-lg-5">
        <div class="card border-0 shadow-sm rounded-3 p-4 h-100">
            @if ($event->banner_path)
                <div class="rounded-3 overflow-hidden mb-3" style="max-height: 200px;">
                    <img src="{{ asset('storage/' . $event->banner_path) }}" class="w-100 h-100 object-fit-cover" alt="Banner">
                </div>
            @endif

            <h5 class="fw-bold text-dark mb-3"><i class="bi bi-info-circle me-2 text-primary"></i>Thông tin tổng quan</h5>

            <ul class="list-unstyled small d-flex flex-column gap-2 mb-3">
                <li><strong class="text-muted">Danh mục:</strong> <span class="badge bg-light text-dark border">{{ $event->category->name }}</span></li>
                <li><strong class="text-muted">Địa điểm:</strong> {{ $event->venue->name }} ({{ $event->venue->city }} - Sức chứa: {{ number_format($event->venue->capacity) }} chỗ)</li>
                <li><strong class="text-muted">Tổng vé phát hành:</strong> {{ number_format($event->ticketTypes->sum('quantity')) }} / {{ number_format($event->venue->capacity) }} chỗ</li>
                @if (($issuedTicketsCount ?? 0) > 0)
                    <li><strong class="text-muted">Tiến độ Check-in:</strong> <span class="badge bg-info text-dark">Đã soát {{ number_format($checkedInTicketsCount ?? 0) }} / {{ number_format($issuedTicketsCount) }} vé đã cấp</span></li>
                @endif
                <li><strong class="text-muted">Địa chỉ:</strong> {{ $event->venue->address }}</li>
                <li><strong class="text-muted">Thời gian bắt đầu:</strong> <span class="text-primary fw-semibold">{{ $event->start_time->format('H:i - d/m/Y') }}</span></li>
                <li><strong class="text-muted">Thời gian kết thúc:</strong> {{ $event->end_time->format('H:i - d/m/Y') }}</li>
                <li><strong class="text-muted">Slug:</strong> <code>{{ $event->slug }}</code></li>
            </ul>

            <h6 class="fw-bold text-dark mb-2">Mô tả:</h6>
            <div class="small text-secondary lh-base" style="white-space: pre-line;">
                {{ $event->description }}
            </div>
        </div>
    </div>

    <!-- Right Column: Ticket Types Management -->
    <div class="col-lg-7">
        <div class="card border-0 shadow-sm rounded-3 p-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
                <div>
                    <h5 class="fw-bold text-dark mb-0"><i class="bi bi-tags me-2 text-primary"></i>Danh Sách Loại Vé</h5>
                    <small class="text-muted">Quản lý giá vé, số lượng và thời gian phát hành</small>
                </div>
                @if ($event->canBeEdited())
                    <a href="{{ route('organizer.events.ticket-types.create', $event) }}" class="btn btn-sm btn-primary">
                        <i class="bi bi-plus-circle me-1"></i> Thêm loại vé
                    </a>
                @endif
            </div>

            @if ($event->ticketTypes->count() > 0)
                <div class="table-responsive">
                    <table class="table table-hover align-middle mb-0">
                        <thead class="table-light small">
                            <tr>
                                <th>Tên loại vé</th>
                                <th>Khu vực</th>
                                <th>Giá vé</th>
                                <th class="text-center">Số lượng</th>
                                <th class="text-center">Đã bán</th>
                                <th class="text-center">Còn lại</th>
                                @if (! $event->isCancelled() && ! $event->hasEnded())
                                    <th class="text-end">Thao tác</th>
                                @endif
                            </tr>
                        </thead>
                        <tbody>
                            @foreach ($event->ticketTypes as $type)
                                <tr>
                                    <td>
                                        <div class="d-flex align-items-center gap-1 flex-wrap">
                                            <span class="fw-bold text-dark">{{ $type->name }}</span>
                                            @if (! $type->is_active)
                                                <span class="badge bg-secondary">Ngừng bán</span>
                                            @endif
                                        </div>
                                        <small class="text-muted">Tối đa: {{ $type->max_per_order }} vé/TK &bull; Đóng: {{ $type->sale_end->format('H:i d/m') }}</small>
                                        @if ($type->description)
                                            <div class="small text-secondary mt-1">{{ \Illuminate\Support\Str::limit($type->description, 90) }}</div>
                                        @endif
                                    </td>
                                    <td>
                                        @if ($type->zone)
                                            <span class="badge bg-secondary-subtle text-secondary-emphasis border">{{ $type->zone }}</span>
                                        @else
                                            <span class="text-muted small">—</span>
                                        @endif
                                    </td>
                                    <td class="fw-bold text-primary">
                                        {{ number_format($type->price, 0, ',', '.') }} đ
                                    </td>
                                    <td class="text-center fw-semibold">{{ number_format($type->quantity) }}</td>
                                    <td class="text-center text-success fw-semibold">{{ number_format($type->sold) }}</td>
                                    <td class="text-center text-secondary fw-semibold">{{ number_format($type->remaining) }}</td>
                                    @if (! $event->isCancelled() && ! $event->hasEnded())
                                        <td class="text-end text-nowrap">
                                            @if ($event->canBeEdited())
                                                <a href="{{ route('organizer.ticket-types.edit', $type) }}" class="btn btn-sm btn-outline-primary" title="Sửa">
                                                    <i class="bi bi-pencil"></i>
                                                </a>
                                            @endif

                                            @if ($type->is_active)
                                                <form method="POST" action="{{ route('organizer.ticket-types.stop-sale', $type) }}" class="d-inline" onsubmit="return confirm('Xác nhận ngừng bán loại vé này? Khách hàng sẽ không thể đặt thêm, các vé đã mua vẫn giữ nguyên hiệu lực.');">
                                                    @csrf
                                                    <button type="submit" class="btn btn-sm btn-outline-warning text-dark" title="Ngừng bán">
                                                        <i class="bi bi-pause-circle"></i>
                                                    </button>
                                                </form>
                                            @else
                                                <form method="POST" action="{{ route('organizer.ticket-types.reopen-sale', $type) }}" class="d-inline" onsubmit="return confirm('Xác nhận mở bán lại loại vé này?');">
                                                    @csrf
                                                    <button type="submit" class="btn btn-sm btn-outline-success" title="Mở bán lại">
                                                        <i class="bi bi-play-circle"></i>
                                                    </button>
                                                </form>
                                            @endif

                                            @if ($event->canBeEdited() && $type->sold === 0 && ($type->order_items_count ?? 0) === 0)
                                                <form method="POST" action="{{ route('organizer.ticket-types.destroy', $type) }}" class="d-inline" onsubmit="return confirm('Bạn có chắc chắn muốn xóa loại vé này?');">
                                                    @csrf
                                                    @method('DELETE')
                                                    <button type="submit" class="btn btn-sm btn-outline-danger" title="Xóa">
                                                        <i class="bi bi-trash"></i>
                                                    </button>
                                                </form>
                                            @endif
                                        </td>
                                    @endif
                                </tr>
                            @endforeach
                        </tbody>
                    </table>
                </div>
            @else
                <div class="text-center py-5 text-muted">
                    <i class="bi bi-tag fs-1 mb-2 d-block"></i>
                    <p class="mb-3">Chưa có loại vé nào cho sự kiện này.</p>
                    @if ($event->canBeEdited())
                        <a href="{{ route('organizer.events.ticket-types.create', $event) }}" class="btn btn-sm btn-primary">
                            <i class="bi bi-plus-circle me-1"></i> Tạo loại vé đầu tiên
                        </a>
                    @endif
                </div>
            @endif
        </div>
    </div>
</div>
@endsection
