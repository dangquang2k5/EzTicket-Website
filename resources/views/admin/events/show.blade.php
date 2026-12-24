@extends('layouts.panel')

@section('title', 'Chi Tiết Sự Kiện: ' . $event->title)
@section('page_title', 'Chi Tiết & Phê Duyệt Sự Kiện')

@section('content')
@include('partials.form-errors')
<div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
    <div>
        <a href="{{ route('admin.events.index') }}" class="btn btn-sm btn-outline-secondary mb-1">
            <i class="bi bi-arrow-left me-1"></i> Danh sách sự kiện
        </a>
        <h4 class="fw-bold mb-0 text-dark">{{ $event->title }}</h4>
    </div>

    <div class="d-flex gap-2 align-items-center flex-wrap">
        <span class="badge {{ $event->statusBadgeClass() }} fs-6 px-3 py-2">
            {{ $event->statusLabel() }}
        </span>
        @if ($event->hasEnded())
            <span class="badge bg-dark fs-6 px-3 py-2">Đã kết thúc</span>
        @endif

        @if ($event->canBeSoftDeleted())
            <form method="POST" action="{{ route('admin.events.destroy', $event) }}" onsubmit="return confirm('Bạn có chắc chắn muốn xóa mềm sự kiện bản nháp này?');">
                @csrf
                @method('DELETE')
                <button type="submit" class="btn btn-outline-secondary">
                    <i class="bi bi-trash me-1"></i> Xóa Mềm Bản Nháp
                </button>
            </form>
        @endif

        @if ($event->isPending())
            <form method="POST" action="{{ route('admin.events.approve', $event) }}" onsubmit="return confirm('Bạn có chắc chắn muốn phê duyệt sự kiện này để mở bán công khai?');">
                @csrf
                <button type="submit" class="btn btn-success fw-semibold">
                    <i class="bi bi-check-lg me-1"></i> Phê Duyệt Sự Kiện
                </button>
            </form>

            <form method="POST" action="{{ route('admin.events.reject', $event) }}" onsubmit="const r = prompt('Nhập lý do từ chối sự kiện để phản hồi cho Ban tổ chức:', 'Vui lòng rà soát lại nội dung mô tả và cấu hình loại vé.'); if (r === null) return false; this.querySelector('[name=rejection_reason]').value = r; return true;">
                @csrf
                <input type="hidden" name="rejection_reason" value="">
                <button type="submit" class="btn btn-outline-warning text-dark fw-semibold">
                    <i class="bi bi-x-lg me-1"></i> Từ Chối Duyệt
                </button>
            </form>
        @endif

        @can('cancel', $event)
            <form method="POST" action="{{ route('admin.events.cancel', $event) }}" onsubmit="return confirm('CẢNH BÁO: Hủy sự kiện sẽ tự động hủy các đơn chờ thanh toán, chuyển hoàn tiền các đơn đã thanh toán và vô hiệu hóa toàn bộ vé hợp lệ. Bạn có chắc chắn không?');">
                @csrf
                <button type="submit" class="btn btn-outline-danger">
                    <i class="bi bi-slash-circle me-1"></i> Hủy Sự Kiện
                </button>
            </form>
        @endcan
    </div>
</div>

@if ($event->isDraft() && $event->rejection_reason)
    <div class="alert alert-warning small mb-4">
        <strong><i class="bi bi-chat-left-text me-1"></i>Lý do từ chối gần nhất:</strong> {{ $event->rejection_reason }}
    </div>
@endif

<div class="row g-4 mb-4">
    <!-- Left Column: Event Details & Organizer -->
    <div class="col-lg-5">
        <div class="card border-0 shadow-sm rounded-3 p-4 mb-4">
            @if ($event->banner_path)
                <div class="rounded-3 overflow-hidden mb-3" style="max-height: 220px;">
                    <img src="{{ asset('storage/' . $event->banner_path) }}" class="w-100 h-100 object-fit-cover" alt="Banner">
                </div>
            @endif

            <h5 class="fw-bold text-dark mb-3"><i class="bi bi-info-circle me-2 text-primary"></i>Thông tin tổng quan</h5>

            <ul class="list-unstyled small d-flex flex-column gap-2 mb-3">
                <li>
                    <strong class="text-muted">Đơn vị tổ chức:</strong>
                    <strong class="text-dark">{{ $event->organizer?->name }}</strong> ({{ $event->organizer?->email }})
                    @if ($event->organizer && ! $event->organizer->is_active)
                        <span class="badge bg-danger ms-1">Đã khóa</span>
                    @endif
                </li>
                <li><strong class="text-muted">Danh mục:</strong> <span class="badge bg-light text-dark border">{{ $event->category?->name }}</span></li>
                <li><strong class="text-muted">Địa điểm:</strong> {{ $event->venue?->name }} ({{ $event->venue?->city }} - Sức chứa: {{ number_format($event->venue?->capacity ?? 0) }} chỗ)</li>
                <li><strong class="text-muted">Tổng vé phát hành:</strong> {{ number_format($event->ticketTypes->sum('quantity')) }} / {{ number_format($event->venue?->capacity ?? 0) }} chỗ</li>
                <li><strong class="text-muted">Địa chỉ:</strong> {{ $event->venue?->address }}</li>
                <li><strong class="text-muted">Thời gian:</strong> <span class="text-primary fw-semibold">{{ $event->start_time?->format('H:i - d/m/Y') }}</span> đến {{ $event->end_time?->format('H:i - d/m/Y') }}</li>
                <li><strong class="text-muted">Slug:</strong> <code>{{ $event->slug }}</code></li>
            </ul>

            <h6 class="fw-bold text-dark mb-2">Mô tả sự kiện:</h6>
            <div class="small text-secondary lh-base" style="white-space: pre-line;">
                {{ $event->description }}
            </div>
        </div>
    </div>

    <!-- Right Column: Ticket Types -->
    <div class="col-lg-7">
        <div class="card border-0 shadow-sm rounded-3 p-4 h-100">
            <h5 class="fw-bold text-dark mb-3 pb-2 border-bottom">
                <i class="bi bi-tags me-2 text-primary"></i>Danh Sách Các Loại Vé ({{ $event->ticketTypes->count() }} loại)
            </h5>

            @if ($event->ticketTypes->count() > 0)
                <div class="table-responsive">
                    <table class="table table-hover align-middle mb-0">
                        <thead class="table-light small">
                            <tr>
                                <th>Tên loại vé</th>
                                <th>Khu vực</th>
                                <th>Giá bán</th>
                                <th class="text-center">Số lượng</th>
                                <th class="text-center">Đã bán</th>
                                <th class="text-center">Còn lại</th>
                                <th>Trạng thái bán</th>
                                <th>Thời gian mở bán</th>
                                @if (! $event->isCancelled() && ! $event->hasEnded())
                                    <th class="text-end">Thao tác</th>
                                @endif
                            </tr>
                        </thead>
                        <tbody>
                            @foreach ($event->ticketTypes as $type)
                                <tr>
                                    <td>
                                        <div class="fw-bold text-dark">{{ $type->name }}</div>
                                        <small class="text-muted">Tối đa: {{ $type->max_per_order }} vé/TK</small>
                                        @if ($type->description)
                                            <div class="small text-secondary mt-1">
                                                <i class="bi bi-info-circle me-1 text-primary"></i>{{ $type->description }}
                                            </div>
                                        @endif
                                    </td>
                                    <td>
                                        @if ($type->zone)
                                            <span class="badge bg-secondary-subtle text-secondary-emphasis border">
                                                <i class="bi bi-geo-alt me-1"></i>{{ $type->zone }}
                                            </span>
                                        @else
                                            <span class="text-muted small">—</span>
                                        @endif
                                    </td>
                                    <td class="fw-bold text-primary text-nowrap">
                                        {{ number_format($type->price, 0, ',', '.') }} đ
                                    </td>
                                    <td class="text-center fw-semibold">{{ number_format($type->quantity) }}</td>
                                    <td class="text-center text-success fw-semibold">{{ number_format($type->sold) }}</td>
                                    <td class="text-center text-secondary fw-semibold">{{ number_format($type->remaining) }}</td>
                                    <td>
                                        @if (! $type->is_active)
                                            <span class="badge bg-secondary">Ngừng bán</span>
                                        @elseif ($type->remaining <= 0)
                                            <span class="badge bg-danger">Hết vé</span>
                                        @else
                                            <span class="badge bg-success-subtle text-success border border-success-subtle">Đang mở</span>
                                        @endif
                                    </td>
                                    <td class="small text-muted text-nowrap">
                                        {{ $type->sale_start->format('H:i d/m/Y') }} - {{ $type->sale_end->format('H:i d/m/Y') }}
                                    </td>
                                    @if (! $event->isCancelled() && ! $event->hasEnded())
                                        <td class="text-end text-nowrap">
                                            @if ($type->is_active)
                                                <form method="POST" action="{{ route('admin.ticket-types.stop-sale', $type) }}" class="d-inline" onsubmit="return confirm('Xác nhận tạm ngừng bán loại vé này? Các vé đã mua trước đó vẫn giữ nguyên hiệu lực.');">
                                                    @csrf
                                                    <button type="submit" class="btn btn-sm btn-outline-warning text-dark" title="Ngừng bán">
                                                        <i class="bi bi-pause-circle"></i> Ngừng bán
                                                    </button>
                                                </form>
                                            @else
                                                <form method="POST" action="{{ route('admin.ticket-types.reopen-sale', $type) }}" class="d-inline" onsubmit="return confirm('Xác nhận mở bán lại loại vé này?');">
                                                    @csrf
                                                    <button type="submit" class="btn btn-sm btn-outline-success" title="Mở bán lại">
                                                        <i class="bi bi-play-circle"></i> Mở bán lại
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
                    <p class="mb-0">Sự kiện này chưa có loại vé nào được tạo.</p>
                </div>
            @endif
        </div>
    </div>
</div>
@endsection
