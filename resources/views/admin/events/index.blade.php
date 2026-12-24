@extends('layouts.panel')

@section('title', 'Phê Duyệt & Quản Lý Sự Kiện')
@section('page_title', 'Quản Lý Sự Kiện Toàn Sàn')

@section('content')
@include('partials.form-errors')
<div class="card border-0 shadow-sm rounded-3 mb-4">
    <div class="card-body p-4">
        <!-- Filter & Search Bar -->
        <form method="GET" action="{{ route('admin.events.index') }}" class="mb-4">
            <div class="row g-3 align-items-center">
                <div class="col-md-5">
                    <div class="input-group">
                        <span class="input-group-text bg-light border-end-0"><i class="bi bi-search text-muted"></i></span>
                        <input type="text" class="form-control border-start-0" name="q" value="{{ request('q') }}" placeholder="Tiêu đề sự kiện, tên ban tổ chức...">
                    </div>
                </div>

                <div class="col-md-4">
                    <select class="form-select" name="status" onchange="this.form.submit()">
                        <option value="">Tất cả sự kiện đang hoạt động</option>
                        <option value="pending" {{ request('status') === 'pending' ? 'selected' : '' }}>Chờ duyệt (Pending)</option>
                        <option value="published" {{ request('status') === 'published' ? 'selected' : '' }}>Đã duyệt / Công khai (Published)</option>
                        <option value="draft" {{ request('status') === 'draft' ? 'selected' : '' }}>Bản nháp (Draft)</option>
                        <option value="cancelled" {{ request('status') === 'cancelled' ? 'selected' : '' }}>Đã hủy (Cancelled)</option>
                        <option value="trashed" {{ request('status') === 'trashed' ? 'selected' : '' }}>Thùng rác / Đã xóa mềm ({{ $trashedCount ?? 0 }})</option>
                    </select>
                </div>

                <div class="col-md-3 d-flex justify-content-md-end gap-2">
                    <button type="submit" class="btn btn-outline-secondary">
                        <i class="bi bi-filter"></i> Lọc
                    </button>
                    @if (!empty($showingTrash) && ($trashedCount ?? 0) > 0)
                        <button type="submit" form="empty-trash-form" class="btn btn-danger text-nowrap">
                            <i class="bi bi-trash3 me-1"></i> Dọn thùng rác
                        </button>
                    @endif
                </div>
            </div>
        </form>

        @if (!empty($showingTrash) && ($trashedCount ?? 0) > 0)
            <form id="empty-trash-form" method="POST" action="{{ route('admin.events.empty-trash') }}" onsubmit="return confirm('Xóa vĩnh viễn toàn bộ {{ $trashedCount }} sự kiện trong thùng rác? Hành động này không thể hoàn tác.');">
                @csrf
                @method('DELETE')
            </form>
        @endif

        @if ($events->count() > 0)
            <div class="table-responsive">
                <table class="table table-hover align-middle mb-0">
                    <thead class="table-light">
                        <tr>
                            <th class="ps-3 py-3">Ảnh</th>
                            <th class="py-3">Tiêu đề sự kiện</th>
                            <th class="py-3">Ban tổ chức</th>
                            <th class="py-3">Thời gian diễn ra</th>
                            <th class="py-3 text-center">Loại vé</th>
                            <th class="py-3">Trạng thái</th>
                            <th class="text-end pe-3 py-3">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($events as $event)
                            <tr>
                                <td class="ps-3 py-3" style="width: 70px;">
                                    <div class="rounded-2 overflow-hidden bg-light d-flex align-items-center justify-content-center" style="width: 60px; height: 42px;">
                                        @if ($event->banner_path)
                                            <img src="{{ asset('storage/' . $event->banner_path) }}" class="w-100 h-100 object-fit-cover" alt="Banner">
                                        @else
                                            <i class="bi bi-image text-muted"></i>
                                        @endif
                                    </div>
                                </td>
                                <td>
                                    @if ($event->trashed())
                                        <span class="fw-bold text-secondary">{{ $event->title }}</span>
                                        <span class="badge bg-dark ms-1">Đã xóa mềm</span>
                                    @else
                                        <a href="{{ route('admin.events.show', $event) }}" class="fw-bold text-dark text-decoration-none">
                                            {{ $event->title }}
                                        </a>
                                    @endif
                                    <div class="small text-muted">{{ $event->category->name }} &bull; {{ $event->venue->city }}</div>
                                </td>
                                <td>
                                    <div class="fw-semibold text-dark">{{ $event->organizer->name }}</div>
                                    <small class="text-muted">{{ $event->organizer->email }}</small>
                                </td>
                                <td class="small">
                                    <div class="fw-semibold text-dark">{{ $event->start_time->format('H:i d/m/Y') }}</div>
                                    <small class="text-muted">Đến {{ $event->end_time->format('H:i d/m/Y') }}</small>
                                </td>
                                <td class="text-center">
                                    <span class="badge bg-secondary-subtle text-secondary border">
                                        {{ $event->ticket_types_count }} loại vé
                                    </span>
                                </td>
                                <td>
                                    <span class="badge {{ $event->statusBadgeClass() }} px-2 py-1">
                                        {{ $event->statusLabel() }}
                                    </span>
                                    @if (! $event->trashed() && $event->hasEnded())
                                        <span class="badge bg-dark-subtle text-dark border ms-1">Đã kết thúc</span>
                                    @endif
                                </td>
                                <td class="text-end pe-3 text-nowrap">
                                    @if ($event->trashed())
                                        <form method="POST" action="{{ route('admin.events.restore', $event->id) }}" class="d-inline">
                                            @csrf
                                            <button type="submit" class="btn btn-sm btn-outline-success" title="Khôi phục bản nháp">
                                                <i class="bi bi-arrow-counterclockwise"></i> Khôi phục
                                            </button>
                                        </form>
                                        <form method="POST" action="{{ route('admin.events.force-destroy', $event->id) }}" class="d-inline" onsubmit="return confirm('Xóa vĩnh viễn sự kiện này và xóa ảnh banner khỏi máy chủ?');">
                                            @csrf
                                            @method('DELETE')
                                            <button type="submit" class="btn btn-sm btn-danger" title="Xóa vĩnh viễn">
                                                <i class="bi bi-trash-fill"></i> Xóa hẳn
                                            </button>
                                        </form>
                                    @else
                                        <a href="{{ route('admin.events.show', $event) }}" class="btn btn-sm btn-outline-info" title="Xem chi tiết">
                                            <i class="bi bi-eye"></i>
                                        </a>

                                        @if ($event->isPending())
                                            <form method="POST" action="{{ route('admin.events.approve', $event) }}" class="d-inline" onsubmit="return confirm('Bạn có chắc chắn muốn phê duyệt sự kiện này?');">
                                                @csrf
                                                <button type="submit" class="btn btn-sm btn-success" title="Phê duyệt sự kiện">
                                                    <i class="bi bi-check-lg"></i>
                                                </button>
                                            </form>

                                            <form method="POST" action="{{ route('admin.events.reject', $event) }}" class="d-inline" onsubmit="const r = prompt('Nhập lý do từ chối sự kiện (gửi cho Ban tổ chức):', 'Vui lòng bổ sung đầy đủ thông tin sự kiện và kiểm tra lại cấu hình vé.'); if (r === null) return false; this.querySelector('[name=rejection_reason]').value = r; return true;">
                                                @csrf
                                                <input type="hidden" name="rejection_reason" value="">
                                                <button type="submit" class="btn btn-sm btn-warning text-dark" title="Từ chối duyệt">
                                                    <i class="bi bi-x-lg"></i>
                                                </button>
                                            </form>
                                        @endif

                                        @if ($event->isDraft() && ! $event->hasEnded())
                                            <form method="POST" action="{{ route('admin.events.destroy', $event) }}" class="d-inline" onsubmit="return confirm('Chuyển sự kiện bản nháp này vào thùng rác (xóa mềm)?');">
                                                @csrf
                                                @method('DELETE')
                                                <button type="submit" class="btn btn-sm btn-outline-secondary" title="Xóa mềm bản nháp">
                                                    <i class="bi bi-trash"></i>
                                                </button>
                                            </form>
                                        @endif

                                        @can('cancel', $event)
                                            <form method="POST" action="{{ route('admin.events.cancel', $event) }}" class="d-inline" onsubmit="return confirm('CẢNH BÁO: Hủy sự kiện sẽ tự động hủy các đơn chờ thanh toán, hoàn tiền các đơn đã thanh toán và vô hiệu hóa toàn bộ vé chưa sử dụng. Bạn có chắc chắn muốn HỦY sự kiện này không?');">
                                                @csrf
                                                <button type="submit" class="btn btn-sm btn-outline-danger" title="Hủy sự kiện">
                                                    <i class="bi bi-slash-circle"></i>
                                                </button>
                                            </form>
                                        @endcan
                                    @endif
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>

            <div class="d-flex justify-content-center mt-4">
                {{ $events->links() }}
            </div>
        @else
            <div class="text-center py-5 text-muted">
                <i class="bi bi-calendar-x fs-1 mb-2 d-block"></i>
                <p>Không tìm thấy sự kiện nào phù hợp.</p>
            </div>
        @endif
    </div>
</div>
@endsection
