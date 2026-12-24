@extends('layouts.app')

@section('title', $event->title)

@section('content')
<div class="mb-3">
    <nav aria-label="breadcrumb">
        <ol class="breadcrumb small">
            <li class="breadcrumb-item"><a href="{{ route('home') }}" class="text-decoration-none">Trang chủ</a></li>
            <li class="breadcrumb-item"><span class="text-secondary">{{ $event->category->name }}</span></li>
            <li class="breadcrumb-item active text-truncate" style="max-width: 300px;">{{ $event->title }}</li>
        </ol>
    </nav>
</div>

<div class="row g-4">
    <!-- Left Column: Event Information -->
    <div class="col-lg-8">
        <div class="card card-custom border-0 shadow-sm overflow-hidden mb-4">
            <!-- Event Banner Image -->
            <div class="position-relative" style="height: 320px; background: linear-gradient(135deg, #1e1b4b 0%, #4338ca 100%);">
                @if ($event->banner_path)
                    <img src="{{ asset('storage/' . $event->banner_path) }}" class="w-100 h-100 object-fit-cover" alt="{{ $event->title }}">
                @else
                    <div class="w-100 h-100 d-flex flex-column align-items-center justify-content-center text-white text-opacity-75">
                        <i class="bi bi-calendar2-event fs-1 mb-2"></i>
                        <span class="fs-5 fw-bold">{{ $event->title }}</span>
                    </div>
                @endif
                <span class="position-absolute top-0 start-0 m-3 badge bg-primary px-3 py-2 rounded-pill fs-6 shadow-sm">
                    {{ $event->category->name }}
                </span>
            </div>

            <div class="card-body p-4">
                <h2 class="fw-bold text-dark mb-3">{{ $event->title }}</h2>

                <!-- Key Event Metrics -->
                <div class="row g-3 p-3 bg-light rounded-3 mb-4">
                    <div class="col-md-6 d-flex align-items-center gap-3">
                        <div class="bg-primary text-white p-2 rounded-3 d-inline-flex">
                            <i class="bi bi-clock-fill fs-5"></i>
                        </div>
                        <div>
                            <small class="text-muted d-block">Thời gian diễn ra</small>
                            <span class="fw-semibold text-dark">
                                {{ $event->start_time->format('H:i - d/m/Y') }} <br>
                                <small class="text-muted">Đến {{ $event->end_time->format('H:i - d/m/Y') }}</small>
                            </span>
                        </div>
                    </div>

                    <div class="col-md-6 d-flex align-items-center gap-3">
                        <div class="bg-danger text-white p-2 rounded-3 d-inline-flex">
                            <i class="bi bi-geo-alt-fill fs-5"></i>
                        </div>
                        <div>
                            <small class="text-muted d-block">Địa điểm tổ chức</small>
                            <span class="fw-semibold text-dark">{{ $event->venue->name }}</span>
                            <small class="text-muted d-block">{{ $event->venue->address }}, {{ $event->venue->city }}</small>
                        </div>
                    </div>
                </div>

                <!-- Event Description -->
                <h5 class="fw-bold text-dark mb-3"><i class="bi bi-info-circle me-2 text-primary"></i>Giới thiệu sự kiện</h5>
                <div class="event-description mb-4">
                    @forelse ($event->description_paragraphs as $paragraph)
                        <p style="white-space: pre-line;">{{ $paragraph }}</p>
                    @empty
                        <p class="text-muted fst-italic mb-0">Thông tin mô tả đang được cập nhật.</p>
                    @endforelse
                </div>

                <!-- Venue Information -->
                <div class="p-3 border rounded-3 bg-light-subtle">
                    <h6 class="fw-bold text-dark mb-2"><i class="bi bi-building me-2 text-primary"></i>Thông tin địa điểm: {{ $event->venue->name }}</h6>
                    <ul class="list-unstyled small text-muted mb-0 d-flex flex-column gap-1">
                        <li><strong>Địa chỉ:</strong> {{ $event->venue->address }}, {{ $event->venue->city }}</li>
                        <li><strong>Sức chứa tối đa:</strong> {{ number_format($event->venue->capacity) }} khán giả</li>
                    </ul>
                </div>
            </div>
        </div>
    </div>

    <!-- Right Column: Ticket Selection Form -->
    <div class="col-lg-4">
        <div class="card card-custom border-0 shadow-sm sticky-top" style="top: 90px;">
            <div class="card-header bg-primary text-white p-3 border-0">
                <h5 class="fw-bold mb-0"><i class="bi bi-ticket-perforated me-2"></i>Chọn Loại Vé</h5>
            </div>

            <div class="card-body p-3 p-md-4">
                @include('partials.form-errors')

                @if ($event->hasEnded())
                    <div class="alert alert-warning small mb-0">
                        <i class="bi bi-exclamation-triangle-fill me-1"></i> Sự kiện đã kết thúc, hiện đã đóng bán vé.
                    </div>
                @elseif ($event->ticketTypes->isEmpty())
                    <div class="alert alert-info small mb-0">
                        <i class="bi bi-info-circle-fill me-1"></i> Ban tổ chức chưa công bố loại vé cho sự kiện này.
                    </div>
                @else
                    @php
                        $now = now();
                        $hasAnyAvailableTicket = false;
                    @endphp
                    <form method="POST" action="{{ route('checkout.store', $event->slug) }}" id="ticketOrderForm">
                        @csrf

                        <div class="d-flex flex-column gap-3 mb-4">
                            @foreach ($event->ticketTypes as $type)
                                @php
                                    $isStopped = ! $type->is_active;
                                    $isUpcomingSale = ! $isStopped && $now->lt($type->sale_start);
                                    $isSaleEnded = ! $isStopped && $now->gt($type->sale_end);
                                    $inSalePeriod = ! $isStopped && ! $isUpcomingSale && ! $isSaleEnded;
                                    $alreadyHeld = (int) ($heldQuantitiesByType[$type->id] ?? 0);
                                    $remainingQuota = max(0, $type->max_per_order - $alreadyHeld);
                                    $availableQty = min($remainingQuota, $type->remaining);
                                    $isAvailable = $inSalePeriod && $availableQty > 0 && empty($existingPendingOrder);
                                    if ($inSalePeriod && $type->remaining > 0) {
                                        $hasAnyAvailableTicket = true;
                                    }
                                @endphp

                                <div class="p-3 border rounded-3 {{ $isAvailable ? 'bg-white' : 'bg-light opacity-75' }}">
                                    <div class="d-flex justify-content-between align-items-start mb-2">
                                        <div>
                                            <h6 class="fw-bold text-dark mb-0">{{ $type->name }}</h6>
                                            @if ($type->zone)
                                                <div class="small text-muted mt-1">
                                                    <i class="bi bi-geo-alt text-danger me-1"></i><span class="badge bg-secondary-subtle text-secondary-emphasis border">{{ $type->zone }}</span>
                                                </div>
                                            @endif
                                            <div class="fw-bold text-primary fs-5 mt-1">
                                                @if ((int) $type->price === 0)
                                                    Miễn phí (0 đ)
                                                @else
                                                    {{ number_format($type->price, 0, ',', '.') }} đ
                                                @endif
                                            </div>
                                        </div>
                                        @if ($isStopped)
                                            <span class="badge bg-secondary">Ngừng bán</span>
                                        @elseif ($isUpcomingSale)
                                            <span class="badge bg-info text-dark">Sắp mở bán</span>
                                        @elseif ($isSaleEnded)
                                            <span class="badge bg-secondary">Đã đóng bán</span>
                                        @elseif ($type->remaining <= 0)
                                            <span class="badge bg-danger">Hết vé</span>
                                        @else
                                            <span class="badge bg-success-subtle text-success border border-success-subtle">
                                                Còn {{ $type->remaining }} vé
                                            </span>
                                        @endif
                                    </div>

                                    @if ($type->description)
                                        <div class="small text-secondary mb-2 bg-light-subtle p-2 rounded border">
                                            <i class="bi bi-info-circle me-1 text-primary"></i>{{ $type->description }}
                                        </div>
                                    @endif

                                    <div class="small text-muted mb-2">
                                        <div>
                                            Giới hạn: tối đa {{ $type->max_per_order }} vé/tài khoản
                                            @if ($alreadyHeld > 0)
                                                <span class="text-primary fw-semibold">(đã mua/giữ {{ $alreadyHeld }} vé)</span>
                                            @endif
                                        </div>
                                        @if ($isUpcomingSale)
                                            <div class="text-info-emphasis fw-semibold">Mở bán từ: {{ $type->sale_start->format('H:i d/m/Y') }}</div>
                                        @endif
                                        <div>Đóng bán: {{ $type->sale_end->format('H:i d/m/Y') }}</div>
                                    </div>

                                    @if ($isAvailable && (! Auth::check() || (! Auth::user()->isAdmin() && Auth::id() !== $event->organizer_id)))
                                        <div class="d-flex align-items-center justify-content-between pt-2 border-top">
                                            <label class="small fw-semibold text-secondary">Số lượng:</label>
                                            <div style="width: 110px;">
                                                <input type="number"
                                                       name="tickets[{{ $type->id }}]"
                                                       class="form-control form-control-sm text-center ticket-qty-input"
                                                       data-price="{{ (int) $type->price }}"
                                                       value="{{ old('tickets.' . $type->id, 0) }}"
                                                       min="0"
                                                       max="{{ $availableQty }}">
                                            </div>
                                        </div>
                                    @endif
                                </div>
                            @endforeach
                        </div>

                        @if (Auth::check() && Auth::id() === $event->organizer_id)
                            <div class="alert alert-info small mb-0">
                                <i class="bi bi-person-workspace me-1"></i> Bạn là <strong>Ban tổ chức</strong> của sự kiện này nên không thể tự đặt mua vé.
                                <div class="mt-2">
                                    <a href="{{ route('organizer.events.show', $event) }}" class="btn btn-sm btn-primary w-100">
                                        <i class="bi bi-gear me-1"></i> Quản lý sự kiện này
                                    </a>
                                </div>
                            </div>
                        @elseif (Auth::check() && Auth::user()->isAdmin())
                            <div class="alert alert-secondary small mb-0">
                                <i class="bi bi-shield-lock me-1"></i> Tài khoản <strong>Quản trị viên</strong> chỉ dùng để kiểm duyệt và giám sát hệ thống.
                                <div class="mt-2">
                                    <a href="{{ route('admin.events.show', $event) }}" class="btn btn-sm btn-outline-dark w-100">
                                        <i class="bi bi-eye me-1"></i> Xem trong Trang Quản Trị
                                    </a>
                                </div>
                            </div>
                        @elseif (! empty($existingPendingOrder))
                            <div class="alert alert-warning small mb-0">
                                <i class="bi bi-hourglass-split me-1"></i> Bạn đang có đơn hàng chờ thanh toán <strong>{{ $existingPendingOrder->order_code }}</strong> cho sự kiện này.
                                <div class="mt-2">
                                    <a href="{{ route('orders.show', $existingPendingOrder->order_code) }}" class="btn btn-sm btn-warning text-dark fw-semibold w-100">
                                        <i class="bi bi-credit-card me-1"></i> Thanh toán hoặc hủy đơn cũ
                                    </a>
                                </div>
                            </div>
                        @elseif (! $hasAnyAvailableTicket)
                            <div class="alert alert-secondary small mb-0">
                                <i class="bi bi-slash-circle me-1"></i> Hiện không có hạng vé nào đang mở bán hoặc sự kiện đã bán hết vé.
                            </div>
                        @else
                            <!-- Live Order Summary -->
                            <div class="p-3 rounded-3 bg-primary bg-opacity-10 border border-primary-subtle mb-3">
                                <div class="d-flex justify-content-between align-items-center small text-secondary mb-1">
                                    <span>Số lượng vé đã chọn:</span>
                                    <strong id="checkoutTotalQty" class="text-dark">0 vé</strong>
                                </div>
                                <div class="d-flex justify-content-between align-items-center">
                                    <span class="fw-semibold text-dark">Tạm tính:</span>
                                    <span id="checkoutTotalAmount" class="fs-5 fw-bold text-primary">0 đ</span>
                                </div>
                            </div>

                            <!-- Customer Info Form -->
                            <h6 class="fw-bold text-dark mb-3"><i class="bi bi-person-bounding-box me-2 text-primary"></i>Thông tin người nhận vé</h6>

                            @auth
                                <div class="mb-2">
                                    <label class="form-label small fw-semibold text-muted mb-1">Họ tên <span class="text-danger">*</span></label>
                                    <input type="text" class="form-control form-control-sm" name="customer_name" value="{{ old('customer_name', Auth::user()->name) }}" required>
                                </div>
                                <div class="mb-2">
                                    <label class="form-label small fw-semibold text-muted mb-1">Email nhận vé <span class="text-danger">*</span></label>
                                    <input type="email" class="form-control form-control-sm" name="customer_email" value="{{ old('customer_email', Auth::user()->email) }}" required>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label small fw-semibold text-muted mb-1">Số điện thoại</label>
                                    <input type="text" class="form-control form-control-sm" name="customer_phone" value="{{ old('customer_phone', Auth::user()->phone) }}" placeholder="0912345678">
                                </div>

                                <button type="submit" id="checkoutSubmitBtn" class="btn btn-primary-custom w-100 py-2 fw-bold">
                                    <i class="bi bi-bag-check me-1"></i> <span id="checkoutSubmitText">Đặt Vé & Giữ Chỗ (15 Phút)</span>
                                </button>
                                <div id="checkoutEmptyHint" class="form-text text-center text-muted small mt-1 d-none">
                                    Vui lòng chọn ít nhất 01 vé ở danh sách bên trên.
                                </div>
                            @else
                                <div class="alert alert-warning small mb-3">
                                    <i class="bi bi-lock me-1"></i> Vui lòng <strong>đăng nhập</strong> tài khoản để tiến hành đặt vé.
                                </div>
                                <a href="{{ route('login', ['redirect' => url()->current()]) }}" class="btn btn-primary-custom w-100 py-2 fw-bold">
                                    <i class="bi bi-box-arrow-in-right me-1"></i> Đăng Nhập Để Mua Vé
                                </a>
                            @endauth
                        @endif
                    </form>
                @endif
            </div>
        </div>
    </div>
</div>
@endsection

@push('styles')
<style>
    .event-description {
        position: relative;
        padding: 1.25rem 1.4rem;
        background: linear-gradient(180deg, #f8f9ff 0%, #f6f8fc 100%);
        border: 1px solid #e6e9f5;
        border-left: 4px solid #4f46e5;
        border-radius: .85rem;
        color: #495057;
        font-size: 1rem;
        line-height: 1.9;
        text-align: justify;
        text-justify: inter-word;
    }

    .event-description p {
        margin-bottom: 1rem;
    }

    .event-description p:first-child {
        color: #343a40;
        font-weight: 500;
    }

    .event-description p:last-child {
        margin-bottom: 0;
    }

    @media (max-width: 575.98px) {
        .event-description {
            text-align: left;
        }
    }
</style>
@endpush

@push('scripts')
<script>
    document.addEventListener('DOMContentLoaded', function () {
        const inputs = document.querySelectorAll('.ticket-qty-input');
        const qtyDisplay = document.getElementById('checkoutTotalQty');
        const amountDisplay = document.getElementById('checkoutTotalAmount');
        const submitBtn = document.getElementById('checkoutSubmitBtn');
        const submitText = document.getElementById('checkoutSubmitText');
        const emptyHint = document.getElementById('checkoutEmptyHint');

        if (!inputs.length || !qtyDisplay || !amountDisplay) {
            return;
        }

        const updateSummary = function () {
            let totalQty = 0;
            let totalAmount = 0;

            inputs.forEach(function (input) {
                const max = parseInt(input.getAttribute('max') || '0', 10);
                let val = parseInt(input.value || '0', 10);
                if (isNaN(val) || val < 0) {
                    val = 0;
                    input.value = '0';
                }
                if (max >= 0 && val > max) {
                    val = max;
                    input.value = String(max);
                }

                const price = parseInt(input.dataset.price || '0', 10);
                totalQty += val;
                totalAmount += val * price;
            });

            qtyDisplay.textContent = totalQty + ' vé';
            amountDisplay.textContent = totalAmount.toLocaleString('vi-VN') + ' đ';

            if (submitBtn) {
                submitBtn.disabled = totalQty === 0;
            }
            if (emptyHint) {
                emptyHint.classList.toggle('d-none', totalQty > 0);
            }
            if (submitText) {
                submitText.textContent = (totalQty > 0 && totalAmount === 0)
                    ? 'Đăng Ký Nhận Vé Miễn Phí'
                    : 'Đặt Vé & Giữ Chỗ (15 Phút)';
            }
        };

        inputs.forEach(function (input) {
            input.addEventListener('input', updateSummary);
            input.addEventListener('change', updateSummary);
        });

        updateSummary();

        document.getElementById('ticketOrderForm')?.addEventListener('submit', function () {
            if (submitBtn) {
                submitBtn.disabled = true;
            }
        });
    });
</script>
@endpush
