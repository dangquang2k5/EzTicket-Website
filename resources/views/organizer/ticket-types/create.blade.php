@extends('layouts.panel')

@section('title', 'Thêm Loại Vé Mới')
@section('page_title', 'Thêm Loại Vé: ' . $event->title)

@section('content')
<div class="row justify-content-center">
    <div class="col-lg-8">
        <div class="card border-0 shadow-sm rounded-3 p-4">
            <div class="d-flex justify-content-between align-items-center mb-4 pb-2 border-bottom">
                <h5 class="fw-bold mb-0 text-dark"><i class="bi bi-tag me-2 text-primary"></i>Thông Tin Loại Vé Mới</h5>
                <a href="{{ route('organizer.events.show', $event) }}" class="btn btn-sm btn-outline-secondary">
                    <i class="bi bi-arrow-left me-1"></i> Quay lại sự kiện
                </a>
            </div>

            @include('partials.form-errors')

            <form method="POST" action="{{ route('organizer.events.ticket-types.store', $event) }}">
                @csrf

                <div class="mb-3">
                    <label for="name" class="form-label fw-semibold">Tên loại vé <span class="text-danger">*</span></label>
                    <input type="text" class="form-control @error('name') is-invalid @enderror" id="name" name="name" value="{{ old('name') }}" required placeholder="Ví dụ: Vé VIP, Vé Tiêu Chuẩn, Early Bird...">
                </div>

                <div class="row g-3 mb-3">
                    <div class="col-md-5">
                        <label for="zone" class="form-label fw-semibold">Khu vực / Vị trí</label>
                        <input type="text" class="form-control @error('zone') is-invalid @enderror" id="zone" name="zone" value="{{ old('zone') }}" maxlength="100" placeholder="Ví dụ: Khu A, Khán đài VIP...">
                        <div class="form-text small text-muted">Hiển thị cho khách khi chọn loại vé.</div>
                    </div>

                    <div class="col-md-7">
                        <label for="description" class="form-label fw-semibold">Quyền lợi của loại vé</label>
                        <textarea class="form-control @error('description') is-invalid @enderror" id="description" name="description" rows="2" maxlength="1000" placeholder="Ví dụ: Bao gồm nước uống, quà tặng và chỗ ngồi gần sân khấu.">{{ old('description') }}</textarea>
                    </div>
                </div>

                @php
                    $venueCap = $venueCapacity ?? ($event->venue?->capacity ?? null);
                    $remCap = $remainingCapacity ?? ($venueCap !== null ? max(0, $venueCap - (int) $event->ticketTypes()->sum('quantity')) : null);
                    $isSoldOutCapacity = $remCap !== null && $remCap <= 0;
                    $defaultQuantity = $remCap !== null ? min(100, max(1, $remCap)) : 100;
                    $defaultMaxPerAccount = min(10, $defaultQuantity);
                    $defaultSaleEnd = ($event->start_time && $event->start_time->isFuture())
                        ? $event->start_time->format('Y-m-d\TH:i')
                        : ($event->end_time ? $event->end_time->format('Y-m-d\TH:i') : now()->addDay()->format('Y-m-d\TH:i'));
                @endphp

                @if ($isSoldOutCapacity)
                    <div class="alert alert-warning small">
                        <i class="bi bi-exclamation-triangle-fill me-1"></i> Tổng số lượng vé đã phát hành của sự kiện đã đạt tối đa sức chứa địa điểm (<strong>{{ number_format($venueCap) }}</strong> chỗ). Vui lòng giảm số lượng ở các hạng vé khác trước khi thêm hạng vé mới.
                    </div>
                @endif

                <div class="row g-3 mb-3">
                    <div class="col-md-6">
                        <label for="price" class="form-label fw-semibold">Giá vé (VNĐ) <span class="text-danger">*</span></label>
                        <div class="input-group">
                            <input type="number" step="1" min="0" max="999999999999" class="form-control @error('price') is-invalid @enderror" id="price" name="price" value="{{ old('price', 0) }}" required>
                            <span class="input-group-text">đ</span>
                        </div>
                        <div class="form-text small text-muted">Nhập <code>0</code> nếu là vé tham dự miễn phí.</div>
                    </div>

                    <div class="col-md-6">
                        <label for="quantity" class="form-label fw-semibold">Tổng số lượng phát hành <span class="text-danger">*</span></label>
                        <input type="number" min="1" @if ($remCap !== null && $remCap > 0) max="{{ $remCap }}" @endif class="form-control @error('quantity') is-invalid @enderror" id="quantity" name="quantity" value="{{ old('quantity', $defaultQuantity) }}" {{ $isSoldOutCapacity ? 'disabled' : 'required' }}>
                        @if ($remCap !== null && $venueCap !== null)
                            <div class="form-text small text-muted">Sức chứa còn lại của địa điểm: <strong>{{ number_format($remCap) }}</strong> / {{ number_format($venueCap) }} chỗ.</div>
                        @endif
                    </div>
                </div>

                <div class="row g-3 mb-3">
                    <div class="col-md-6">
                        <label for="sale_start" class="form-label fw-semibold">Thời gian mở bán <span class="text-danger">*</span></label>
                        <input type="datetime-local" class="form-control @error('sale_start') is-invalid @enderror" id="sale_start" name="sale_start" value="{{ old('sale_start', now()->format('Y-m-d\TH:i')) }}" required>
                    </div>

                    <div class="col-md-6">
                        <label for="sale_end" class="form-label fw-semibold">Thời gian kết thúc bán <span class="text-danger">*</span></label>
                        <input type="datetime-local" class="form-control @error('sale_end') is-invalid @enderror" id="sale_end" name="sale_end" value="{{ old('sale_end', $defaultSaleEnd) }}" required>
                    </div>
                </div>

                <div class="mb-4">
                    <label for="max_per_order" class="form-label fw-semibold">Số lượng vé tối đa mỗi tài khoản <span class="text-danger">*</span></label>
                    <input type="number" min="1" max="50" class="form-control @error('max_per_order') is-invalid @enderror" id="max_per_order" name="max_per_order" value="{{ old('max_per_order', $defaultMaxPerAccount) }}" required>
                    <div class="form-text small text-muted">Giới hạn tổng số vé một tài khoản được phép mua/giữ để ngăn chặn đầu cơ gom vé.</div>
                </div>

                <div class="d-flex justify-content-end gap-2">
                    <a href="{{ route('organizer.events.show', $event) }}" class="btn btn-outline-secondary">Hủy bỏ</a>
                    <button type="submit" class="btn btn-primary px-4 fw-semibold" {{ $isSoldOutCapacity ? 'disabled' : '' }}>
                        <i class="bi bi-plus-circle me-1"></i> Lưu Loại Vé
                    </button>
                </div>
            </form>
        </div>
    </div>
</div>
@endsection
