@extends('layouts.app')

@section('title', 'Chi Tiết Đơn Hàng ' . $order->order_code)

@section('content')
<div class="row justify-content-center">
    <div class="col-lg-9">
        <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2 no-print">
            <div>
                <a href="{{ route('orders.index') }}" class="text-decoration-none small text-muted mb-1 d-inline-block">
                    <i class="bi bi-arrow-left me-1"></i> Quay lại danh sách đơn hàng
                </a>
                <h3 class="fw-bold mb-0">
                    Đơn Hàng <span class="ticket-code-font text-primary">{{ $order->order_code }}</span>
                </h3>
            </div>
            <div>
                <span class="badge {{ $order->statusBadgeClass() }} fs-6 px-3 py-2 shadow-sm">
                    {{ $order->statusLabel() }}
                </span>
            </div>
        </div>

        <div class="no-print">
            @include('partials.form-errors')
        </div>

        <!-- Conditional Alerts based on Status -->
        @if ($order->isPending())
            @php
                $remainingSeconds = $order->expires_at ? max(0, (int) now()->diffInSeconds($order->expires_at, false)) : 0;
                $initialMins = str_pad((string) intdiv($remainingSeconds, 60), 2, '0', STR_PAD_LEFT);
                $initialSecs = str_pad((string) ($remainingSeconds % 60), 2, '0', STR_PAD_LEFT);
            @endphp
            <div class="card border-warning bg-warning bg-opacity-10 mb-4 shadow-sm no-print">
                <div class="card-body p-4 d-flex align-items-start gap-3">
                    <i class="bi bi-clock-history fs-3 text-warning"></i>
                    <div class="flex-grow-1">
                        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1">
                            <h5 class="fw-bold text-dark mb-0">Đơn hàng đang chờ thanh toán</h5>
                            @if ($order->expires_at)
                                <span id="orderCountdownBadge"
                                      data-remaining-sec="{{ $remainingSeconds }}"
                                      class="badge bg-danger fs-6 px-3 py-1">
                                    <i class="bi bi-hourglass-split me-1"></i><span id="orderCountdownText">{{ $initialMins }}:{{ $initialSecs }}</span>
                                </span>
                            @endif
                        </div>
                        <p class="small text-secondary mb-0">
                            Vé của bạn đang được tạm giữ trong vòng 15 phút. Vui lòng thanh toán trước
                            <strong class="text-danger">{{ $order->expires_at?->format('H:i:s d/m/Y') }}</strong>
                            để tránh bị hủy tự động và giải phóng vé cho người khác.
                        </p>
                    </div>
                </div>
            </div>
        @elseif ($order->isPaid())
            <div class="card border-success bg-success bg-opacity-10 mb-4 shadow-sm no-print">
                <div class="card-body p-3 d-flex align-items-center gap-3">
                    <i class="bi bi-check-circle-fill fs-3 text-success"></i>
                    <div>
                        <h6 class="fw-bold text-success mb-1">
                            {{ $order->payment_method === 'free' ? 'Đăng ký vé miễn phí hoàn tất!' : 'Thanh toán hoàn tất!' }}
                            @if ($order->isPartiallyRefunded())
                                <span class="badge bg-info text-dark ms-1">Đã hoàn một phần: {{ number_format($order->refunded_amount, 0, ',', '.') }} đ</span>
                            @endif
                        </h6>
                        <small class="text-muted">
                            Hình thức: <strong>{{ $order->paymentMethodLabel() }}</strong> &bull; Thời gian: {{ $order->paid_at?->format('H:i - d/m/Y') }}.
                        </small>
                    </div>
                </div>
            </div>
        @elseif ($order->isRefunded())
            <div class="card border-info bg-info bg-opacity-10 mb-4 shadow-sm no-print">
                <div class="card-body p-3 d-flex align-items-center gap-3">
                    <i class="bi bi-arrow-counterclockwise fs-3 text-info"></i>
                    <div>
                        <h6 class="fw-bold text-dark mb-1">Đơn hàng đã chuyển hoàn tiền ({{ number_format((int) $order->refunded_amount > 0 ? $order->refunded_amount : $order->total_amount, 0, ',', '.') }} đ)</h6>
                        <small class="text-secondary">
                            {{ $order->refund_reason ?: 'Các vé chưa sử dụng của đơn hàng đã được vô hiệu hóa và giao dịch được ghi nhận hoàn tiền.' }}
                        </small>
                    </div>
                </div>
            </div>
        @elseif ($order->isCancelled())
            <div class="card border-danger bg-danger bg-opacity-10 mb-4 shadow-sm no-print">
                <div class="card-body p-3 d-flex align-items-center gap-3">
                    <i class="bi bi-x-circle-fill fs-3 text-danger"></i>
                    <div>
                        <h6 class="fw-bold text-danger mb-1">Đơn hàng đã bị hủy</h6>
                        <small class="text-muted">Đơn hàng này không còn hiệu lực và các vé đã được hoàn trả lại hệ thống.</small>
                    </div>
                </div>
            </div>
        @endif

        <div class="row g-4 mb-4 no-print">
            <!-- Order Summary & Items -->
            <div class="col-md-7">
                <div class="card card-custom border-0 shadow-sm p-4 h-100">
                    <h5 class="fw-bold text-dark mb-3"><i class="bi bi-list-check me-2 text-primary"></i>Chi tiết vé đã đặt</h5>

                    <div class="table-responsive mb-3">
                        <table class="table table-borderless align-middle mb-0">
                            <thead class="border-bottom text-muted small">
                                <tr>
                                    <th>Loại vé</th>
                                    <th class="text-center">Số lượng</th>
                                    <th class="text-end">Đơn giá</th>
                                    <th class="text-end">Thành tiền</th>
                                </tr>
                            </thead>
                            <tbody>
                                @foreach ($order->orderItems as $item)
                                    <tr class="border-bottom">
                                        <td class="py-3">
                                            <div class="fw-bold text-dark">{{ $item->ticketType?->name ?? 'Loại vé không xác định' }}</div>
                                            @if ($item->ticketType?->zone)
                                                <span class="badge bg-secondary-subtle text-secondary-emphasis border me-1 small">{{ $item->ticketType->zone }}</span>
                                            @endif
                                            <small class="text-muted">{{ $item->ticketType?->event?->title ?? 'Sự kiện không còn tồn tại' }}</small>
                                        </td>
                                        <td class="text-center py-3 fw-semibold">x{{ $item->quantity }}</td>
                                        <td class="text-end py-3 text-muted">{{ number_format($item->unit_price, 0, ',', '.') }} đ</td>
                                        <td class="text-end py-3 fw-bold text-dark">{{ number_format($item->subtotal, 0, ',', '.') }} đ</td>
                                    </tr>
                                @endforeach
                            </tbody>
                            <tfoot>
                                <tr>
                                    <td colspan="3" class="text-end pt-3 fw-bold fs-6">Tổng cộng thanh toán:</td>
                                    <td class="text-end pt-3 fw-bold fs-5 text-primary">
                                        {{ number_format($order->total_amount, 0, ',', '.') }} đ
                                    </td>
                                </tr>
                                @if ((int) $order->refunded_amount > 0)
                                    <tr>
                                        <td colspan="3" class="text-end pt-1 small text-danger fw-semibold">Đã hoàn tiền:</td>
                                        <td class="text-end pt-1 text-danger fw-bold">
                                            -{{ number_format($order->refunded_amount, 0, ',', '.') }} đ
                                        </td>
                                    </tr>
                                @endif
                            </tfoot>
                        </table>
                    </div>

                    <!-- Event Quick Information -->
                    @php $firstEvent = $order->orderItems->first()?->ticketType?->event; @endphp
                    @if ($firstEvent)
                        <div class="p-3 bg-light rounded-3 mt-auto">
                            <h6 class="fw-bold text-dark mb-1"><i class="bi bi-geo-alt me-1 text-danger"></i> {{ $firstEvent->venue?->name ?? 'Không xác định' }}</h6>
                            <small class="text-muted d-block">{{ $firstEvent->venue?->address }}, {{ $firstEvent->venue?->city }}</small>
                            <small class="text-primary fw-semibold d-block mt-1">
                                <i class="bi bi-calendar-event me-1"></i> Bắt đầu: {{ $firstEvent->start_time?->format('H:i - d/m/Y') }}
                            </small>
                        </div>
                    @endif
                </div>
            </div>

            <!-- Customer & Payment Action Column -->
            <div class="col-md-5">
                <!-- Customer Details -->
                <div class="card card-custom border-0 shadow-sm p-4 mb-4">
                    <h5 class="fw-bold text-dark mb-3"><i class="bi bi-person-lines-fill me-2 text-primary"></i>Thông tin người nhận</h5>
                    <ul class="list-unstyled small d-flex flex-column gap-2 mb-0">
                        <li><span class="text-muted">Họ và tên:</span> <strong class="text-dark">{{ $order->customer_name }}</strong></li>
                        <li><span class="text-muted">Email:</span> <strong class="text-dark">{{ $order->customer_email }}</strong></li>
                        <li><span class="text-muted">Số điện thoại:</span> <strong class="text-dark">{{ $order->customer_phone ?: 'Chưa cung cấp' }}</strong></li>
                        <li><span class="text-muted">Thời điểm tạo đơn:</span> <strong class="text-dark">{{ $order->created_at->format('H:i:s d/m/Y') }}</strong></li>
                    </ul>
                </div>

                <!-- Payment Form (If Pending & Owner) -->
                @if ($order->isPending())
                    @can('pay', $order)
                    <div class="card card-custom border-0 shadow-sm p-4">
                        <h5 class="fw-bold text-dark mb-3"><i class="bi bi-credit-card me-2 text-primary"></i>Thanh toán giả lập</h5>

                        <form method="POST" action="{{ route('orders.pay', $order->order_code) }}" class="mb-3">
                            @csrf

                            <div class="mb-3">
                                <label class="form-label small fw-semibold text-muted">Chọn phương thức:</label>
                                <div class="d-flex flex-column gap-2">
                                    <div class="form-check p-3 border rounded-3 bg-light">
                                        <input class="form-check-input" type="radio" name="payment_method" id="pay_bank" value="bank_transfer" {{ old('payment_method', 'bank_transfer') === 'bank_transfer' ? 'checked' : '' }}>
                                        <label class="form-check-label fw-semibold text-dark" for="pay_bank">
                                            <i class="bi bi-bank text-primary me-1"></i> Chuyển khoản ngân hàng (QR Fast)
                                        </label>
                                    </div>
                                    <div class="form-check p-3 border rounded-3 bg-light">
                                        <input class="form-check-input" type="radio" name="payment_method" id="pay_momo" value="momo" {{ old('payment_method') === 'momo' ? 'checked' : '' }}>
                                        <label class="form-check-label fw-semibold text-dark" for="pay_momo">
                                            <i class="bi bi-wallet2 text-danger me-1"></i> Ví điện tử MoMo
                                        </label>
                                    </div>
                                    <div class="form-check p-3 border rounded-3 bg-light">
                                        <input class="form-check-input" type="radio" name="payment_method" id="pay_card" value="card" {{ old('payment_method') === 'card' ? 'checked' : '' }}>
                                        <label class="form-check-label fw-semibold text-dark" for="pay_card">
                                            <i class="bi bi-credit-card text-success me-1"></i> Thẻ quốc tế Visa / MasterCard
                                        </label>
                                    </div>
                                </div>
                            </div>

                            <button type="submit" id="paySubmitButton" class="btn btn-primary-custom w-100 py-2 fw-bold">
                                <i class="bi bi-check2-circle me-1"></i> Xác Nhận Thanh Toán ({{ number_format($order->total_amount, 0, ',', '.') }} đ)
                            </button>
                        </form>

                        <!-- Cancel Order Button -->
                        <form method="POST" action="{{ route('orders.cancel', $order->order_code) }}" onsubmit="return confirm('Bạn có chắc chắn muốn hủy đơn hàng này không?');">
                            @csrf
                            <button type="submit" class="btn btn-outline-danger btn-sm w-100">
                                <i class="bi bi-x-circle me-1"></i> Hủy đơn hàng này
                            </button>
                        </form>
                    </div>
                    @endcan
                @endif
            </div>
        </div>

        <!-- Generated Tickets List (When Paid or Refunded) -->
        @if (($order->isPaid() || $order->isRefunded()) && $order->tickets->count() > 0)
            <div class="card card-custom border-0 shadow-sm p-4 mb-4">
                <div class="d-flex justify-content-between align-items-center mb-3">
                    <h5 class="fw-bold text-dark mb-0"><i class="bi bi-ticket-perforated-fill me-2 text-primary"></i>Danh Sách Vé Điện Tử ({{ $order->tickets->count() }} vé)</h5>
                    <button class="btn btn-sm btn-outline-primary" onclick="window.print()">
                        <i class="bi bi-printer me-1"></i> In toàn bộ vé
                    </button>
                </div>

                <div class="row g-3">
                    @foreach ($order->tickets as $ticket)
                        @php
                            $ticketItem = $ticket->orderItem;
                            $ticketType = $ticketItem?->ticketType;
                            $ticketEvent = $ticketType?->event;
                        @endphp
                        <div class="col-md-6">
                            <div class="card card-ticket border border-2 rounded-3 p-3 bg-light shadow-sm position-relative">
                                <div class="d-flex justify-content-between align-items-start mb-2">
                                    <span class="badge {{ $ticket->statusBadgeClass() }}">
                                        {{ $ticket->statusLabel() }}
                                    </span>
                                    <small class="text-muted">Mã vé điện tử</small>
                                </div>

                                <div class="p-3 bg-white rounded border text-center my-2">
                                    <div class="mb-2">
                                        @if ($ticket->isCancelled())
                                            <div class="d-inline-flex flex-column align-items-center justify-content-center border rounded bg-light text-danger p-2" style="width: 130px; height: 130px;">
                                                <i class="bi bi-qr-code fs-2 opacity-50"></i>
                                                <small class="fw-semibold mt-1" style="font-size: 0.72rem;">Mã QR đã vô hiệu</small>
                                            </div>
                                        @else
                                            <img src="{{ ($qrTicketService ?? app(\App\Services\QrTicketService::class))->svgDataUri($ticket) }}" alt="QR Code {{ $ticket->ticket_code }}" class="img-fluid bg-white p-1 rounded border shadow-sm" style="max-width: 130px; aspect-ratio: 1/1;" />
                                        @endif
                                    </div>
                                    <small class="text-muted d-block text-uppercase letter-spacing-1 mb-1" style="font-size: 0.75rem;">Mã vé điểm danh</small>
                                    <span class="ticket-code-font fs-4 text-primary fw-bold letter-spacing-1 d-block">
                                        {{ $ticket->ticket_code }}
                                    </span>
                                </div>

                                <h6 class="fw-bold text-dark mb-1 text-truncate">{{ $ticketEvent?->title ?? 'Sự kiện không còn tồn tại' }}</h6>
                                <div class="small text-secondary mb-1">
                                    <strong>Loại vé:</strong> {{ $ticketType?->name ?? 'Không xác định' }}
                                    @if ($ticketType?->zone)
                                        <span class="badge bg-secondary-subtle text-secondary-emphasis border ms-1">{{ $ticketType->zone }}</span>
                                    @endif
                                </div>
                                <div class="small text-muted mb-2">
                                    <i class="bi bi-clock me-1"></i> {{ $ticketEvent?->start_time?->format('H:i - d/m/Y') ?? 'Chưa xác định' }}
                                </div>
                                <div class="small text-muted">
                                    <i class="bi bi-geo-alt me-1 text-danger"></i> {{ $ticketEvent?->venue?->name ?? 'Không xác định' }}
                                </div>

                                <div class="mt-auto pt-2 border-top d-flex justify-content-between align-items-center">
                                    @if ($ticket->isUsed())
                                        <small class="text-info fw-semibold">
                                            <i class="bi bi-check-all me-1"></i> Đã soát vé lúc: {{ $ticket->checked_in_at?->format('H:i d/m/Y') }}
                                        </small>
                                    @elseif ($ticket->isCancelled())
                                        <div>
                                            <small class="text-danger fw-semibold d-block">
                                                <i class="bi bi-x-circle me-1"></i> Vé đã bị hủy
                                            </small>
                                            @if ($ticket->cancel_reason)
                                                <small class="text-muted d-block" style="font-size: 0.75rem;">Lý do: {{ $ticket->cancel_reason }}</small>
                                            @endif
                                        </div>
                                    @else
                                        <small class="text-success fw-semibold">
                                            <i class="bi bi-check2-circle me-1"></i> Sẵn sàng sử dụng
                                        </small>
                                    @endif
                                    @if (! $ticket->isCancelled() && ! $ticketEvent?->isCancelled())
                                        <a href="{{ route('tickets.pdf', $ticket) }}" class="btn btn-sm btn-outline-danger rounded-pill px-3">
                                            <i class="bi bi-file-earmark-pdf me-1"></i> Tải PDF
                                        </a>
                                    @endif
                                </div>
                            </div>
                        </div>
                    @endforeach
                </div>
            </div>
        @endif
    </div>
</div>
@endsection

@if ($order->isPending() && $order->expires_at)
    @push('scripts')
    <script>
        document.addEventListener('DOMContentLoaded', function () {
            const badge = document.getElementById('orderCountdownBadge');
            const text = document.getElementById('orderCountdownText');
            const payButton = document.getElementById('paySubmitButton');
            if (!badge || !text) {
                return;
            }

            const initialRemainingSec = parseInt(badge.dataset.remainingSec || '0', 10);
            const startedAt = performance.now();
            let timer = null;

            const tick = function () {
                const elapsedSec = Math.floor((performance.now() - startedAt) / 1000);
                const diffSec = Math.max(0, initialRemainingSec - elapsedSec);
                const mins = String(Math.floor(diffSec / 60)).padStart(2, '0');
                const secs = String(diffSec % 60).padStart(2, '0');
                text.textContent = mins + ':' + secs;

                if (diffSec <= 0) {
                    text.textContent = 'Đã hết hạn';
                    if (payButton) {
                        payButton.disabled = true;
                        payButton.textContent = 'Đơn hàng đã hết thời gian giữ chỗ';
                    }
                    if (timer !== null) {
                        clearInterval(timer);
                    }
                    setTimeout(function () {
                        window.location.reload();
                    }, 1500);
                }
            };

            tick();
            if (initialRemainingSec > 0) {
                timer = setInterval(tick, 1000);
            }
        });
    </script>
    @endpush
@endif
