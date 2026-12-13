@extends('layouts.panel')

@section('title', 'Đơn Hàng Bán Vé')
@section('page_title', 'Danh Sách Đơn Hàng Của Các Sự Kiện')

@section('content')
<div class="card border-0 shadow-sm rounded-3 mb-4">
    <div class="card-body p-4">
        <!-- Filter Bar -->
        <form method="GET" action="{{ route('organizer.orders.index') }}" class="mb-4">
            <div class="row g-2 align-items-center">
                <div class="col-md-4">
                    <div class="input-group">
                        <span class="input-group-text bg-light border-end-0"><i class="bi bi-search text-muted"></i></span>
                        <input type="text" class="form-control border-start-0" name="q" value="{{ request('q') }}" placeholder="Mã đơn, tên khách, email, SĐT...">
                    </div>
                </div>

                <div class="col-md-4">
                    <select class="form-select" name="event_id" onchange="this.form.submit()">
                        <option value="">Tất cả sự kiện của tôi</option>
                        @foreach (($organizerEvents ?? []) as $ev)
                            <option value="{{ $ev->id }}" {{ (string) request('event_id') === (string) $ev->id ? 'selected' : '' }}>
                                {{ $ev->title }}
                            </option>
                        @endforeach
                    </select>
                </div>

                <div class="col-md-2">
                    <select class="form-select" name="status" onchange="this.form.submit()">
                        <option value="">Mọi trạng thái</option>
                        <option value="pending" {{ request('status') === 'pending' ? 'selected' : '' }}>Chờ thanh toán</option>
                        <option value="paid" {{ request('status') === 'paid' ? 'selected' : '' }}>Đã thanh toán</option>
                        <option value="refunded" {{ request('status') === 'refunded' ? 'selected' : '' }}>Đã hoàn tiền</option>
                        <option value="cancelled" {{ request('status') === 'cancelled' ? 'selected' : '' }}>Đã hủy</option>
                    </select>
                </div>

                <div class="col-md-2 d-flex justify-content-md-end">
                    <button type="submit" class="btn btn-outline-secondary w-100">
                        <i class="bi bi-filter"></i> Lọc
                    </button>
                </div>
            </div>
        </form>

        @if ($orders->count() > 0)
            <div class="table-responsive">
                <table class="table table-hover align-middle mb-0">
                    <thead class="table-light">
                        <tr>
                            <th class="ps-3 py-3">Mã đơn hàng</th>
                            <th class="py-3">Khách hàng</th>
                            <th class="py-3">Sự kiện liên quan</th>
                            <th class="py-3">Tổng tiền</th>
                            <th class="py-3">Trạng thái</th>
                            <th class="py-3">Ngày tạo</th>
                            <th class="text-end pe-3 py-3">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach ($orders as $order)
                            @php
                                $firstEvent = $order->orderItems->first()?->ticketType?->event;
                            @endphp
                            <tr>
                                <td class="ps-3 py-3">
                                    <a href="{{ route('organizer.orders.show', $order->order_code) }}" class="fw-bold ticket-code-font text-primary text-decoration-none">
                                        {{ $order->order_code }}
                                    </a>
                                </td>
                                <td>
                                    <div class="fw-semibold text-dark">{{ $order->customer_name }}</div>
                                    <small class="text-muted">{{ $order->customer_email }}</small>
                                </td>
                                <td>
                                    <div class="text-truncate" style="max-width: 200px;">
                                        {{ $firstEvent?->title ?? 'N/A' }}
                                    </div>
                                </td>
                                <td class="fw-bold text-dark">
                                    {{ number_format($order->total_amount, 0, ',', '.') }} đ
                                </td>
                                <td>
                                    <span class="badge {{ $order->statusBadgeClass() }} px-2 py-1">
                                        {{ $order->statusLabel() }}
                                    </span>
                                </td>
                                <td class="small text-muted">
                                    {{ $order->created_at->format('H:i - d/m/Y') }}
                                </td>
                                <td class="text-end pe-3">
                                    <a href="{{ route('organizer.orders.show', $order->order_code) }}" class="btn btn-sm btn-outline-primary">
                                        Chi tiết
                                    </a>
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>

            <div class="d-flex justify-content-center mt-4">
                {{ $orders->links() }}
            </div>
        @else
            <div class="text-center py-5 text-muted">
                <i class="bi bi-receipt fs-1 mb-2 d-block"></i>
                <p>Không có đơn hàng nào phù hợp với điều kiện tìm kiếm.</p>
            </div>
        @endif
    </div>
</div>
@endsection
