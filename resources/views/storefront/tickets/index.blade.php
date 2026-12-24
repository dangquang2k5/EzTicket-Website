@extends('layouts.app')

@section('title', 'Vé Của Tôi')

@section('content')
<div class="row justify-content-center">
    <div class="col-lg-10">
        <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2 no-print">
            <div>
                <h3 class="fw-bold mb-1"><i class="bi bi-ticket-detailed-fill text-primary me-2"></i>Vé Điện Tử Của Tôi</h3>
                <p class="text-muted small mb-0">Quản lý các vé sự kiện hợp lệ và sử dụng khi đến tham dự sự kiện</p>
            </div>
            @if ($tickets->count() > 0)
                <button class="btn btn-outline-secondary btn-sm" onclick="window.print()">
                    <i class="bi bi-printer me-1"></i> In danh sách vé
                </button>
            @endif
        </div>

        @if ($tickets->count() > 0)
            <div class="row g-4 mb-4">
                @foreach ($tickets as $ticket)
                    @php
                        $item = $ticket->orderItem;
                        $ticketType = $item?->ticketType;
                        $event = $ticketType?->event;
                    @endphp
                    <div class="col-md-6 col-lg-6 ticket-print-col">
                        <div class="card card-ticket card-custom border-2 p-4 h-100 position-relative shadow-sm">
                            <div class="d-flex justify-content-between align-items-start mb-2">
                                <span class="badge {{ $ticket->statusBadgeClass() }} px-3 py-1">
                                    {{ $ticket->statusLabel() }}
                                </span>
                                <small class="text-muted">Đơn: <a href="{{ route('orders.show', $item->order->order_code) }}" class="text-decoration-none ticket-code-font">{{ $item->order->order_code }}</a></small>
                            </div>

                            <!-- Ticket Code Monospace Box with QR -->
                            <div class="p-3 bg-light rounded-3 border text-center my-3">
                                <div class="mb-2">
                                    @if ($ticket->isCancelled())
                                        <div class="d-inline-flex flex-column align-items-center justify-content-center border rounded bg-white text-danger p-2" style="width: 140px; height: 140px;">
                                            <i class="bi bi-qr-code fs-2 opacity-50"></i>
                                            <small class="fw-semibold mt-1" style="font-size: 0.75rem;">Mã QR đã vô hiệu</small>
                                        </div>
                                    @else
                                        <img src="{{ ($qrTicketService ?? app(\App\Services\QrTicketService::class))->svgDataUri($ticket) }}" alt="QR Code {{ $ticket->ticket_code }}" class="img-fluid bg-white p-2 rounded border shadow-sm" style="max-width: 140px; aspect-ratio: 1/1;" />
                                    @endif
                                </div>
                                <small class="text-muted d-block text-uppercase letter-spacing-1 mb-1">Mã Vé Điểm Danh / Check-in</small>
                                <span class="ticket-code-font fs-3 text-primary fw-bold letter-spacing-2">
                                    {{ $ticket->ticket_code }}
                                </span>
                            </div>

                            <h5 class="fw-bold text-dark mb-2 text-truncate-2">{{ $event?->title ?? 'Sự kiện không còn tồn tại' }}</h5>

                            <div class="d-flex flex-column gap-1 small text-muted mb-3">
                                <div>
                                    <strong>Hạng vé:</strong> <span class="text-dark fw-semibold">{{ $ticketType?->name ?? 'Không xác định' }}</span> ({{ number_format($item->unit_price, 0, ',', '.') }} đ)
                                    @if ($ticketType?->zone)
                                        <span class="badge bg-secondary-subtle text-secondary-emphasis border ms-1">{{ $ticketType->zone }}</span>
                                    @endif
                                </div>
                                <div><i class="bi bi-clock me-1 text-primary"></i> {{ $event?->start_time?->format('H:i - d/m/Y') ?? 'Chưa xác định' }}</div>
                                <div><i class="bi bi-geo-alt me-1 text-danger"></i> {{ $event?->venue?->name ?? 'Không xác định' }}@if ($event?->venue?->address) ({{ $event->venue->address }})@endif</div>
                                <div><i class="bi bi-person me-1 text-secondary"></i> Khách tham dự: <strong class="text-dark">{{ $item->order->customer_name }}</strong></div>
                            </div>

                            <div class="mt-auto pt-3 border-top">
                                @if ($ticket->isUsed())
                                    <div class="p-2 rounded bg-info bg-opacity-10 text-info small fw-semibold mb-2">
                                        <i class="bi bi-check-circle-fill me-1"></i> Đã hoàn tất check-in lúc: {{ $ticket->checked_in_at?->format('H:i - d/m/Y') }}
                                    </div>
                                @elseif ($ticket->isCancelled())
                                    <div class="p-2 rounded bg-danger bg-opacity-10 text-danger small fw-semibold mb-2">
                                        <div><i class="bi bi-x-circle-fill me-1"></i> Vé đã bị hủy, không còn hiệu lực sử dụng</div>
                                        @if ($ticket->cancel_reason)
                                            <div class="fw-normal text-secondary mt-1">Lý do: {{ $ticket->cancel_reason }}</div>
                                        @endif
                                    </div>
                                @else
                                    <div class="mb-2">
                                        <small class="text-success"><i class="bi bi-check2-circle me-1"></i> Sẵn sàng sử dụng</small>
                                    </div>
                                @endif
                                @if (! $ticket->isCancelled() && ! $event?->isCancelled())
                                    <div class="d-flex justify-content-end gap-2">
                                        <a href="{{ route('tickets.pdf', $ticket) }}" class="btn btn-sm btn-outline-danger rounded-pill px-3" title="Tải vé điện tử PDF khổ A5">
                                            <i class="bi bi-file-earmark-pdf me-1"></i> Tải vé PDF
                                        </a>
                                        <button type="button" class="btn btn-sm btn-outline-secondary rounded-pill px-3 btn-print-single-ticket" title="In riêng thẻ vé này">
                                            <i class="bi bi-printer me-1"></i> In vé
                                        </button>
                                    </div>
                                @endif
                            </div>
                        </div>
                    </div>
                @endforeach
            </div>

            <div class="d-flex justify-content-center">
                {{ $tickets->links() }}
            </div>
        @else
            <div class="card card-custom border-0 shadow-sm p-5 text-center">
                <div class="text-muted mb-3">
                    <i class="bi bi-ticket-perforated" style="font-size: 3.5rem;"></i>
                </div>
                <h4 class="fw-bold mb-2">Bạn chưa có vé điện tử nào</h4>
                <p class="text-secondary mb-3">Sau khi đặt vé và thanh toán thành công, vé điện tử với mã check-in độc nhất sẽ xuất hiện tại đây.</p>
                <div>
                    <a href="{{ route('home') }}" class="btn btn-primary-custom px-4">
                        <i class="bi bi-compass me-1"></i> Khám Phá Sự Kiện Ngay
                    </a>
                </div>
            </div>
        @endif
    </div>
</div>
@endsection

@push('scripts')
<script>
    document.addEventListener('DOMContentLoaded', function () {
        document.querySelectorAll('.btn-print-single-ticket').forEach(function (button) {
            button.addEventListener('click', function () {
                const col = button.closest('.ticket-print-col');
                if (!col) {
                    window.print();
                    return;
                }

                document.body.classList.add('printing-single-ticket');
                col.classList.add('print-selected');

                const cleanup = function () {
                    document.body.classList.remove('printing-single-ticket');
                    col.classList.remove('print-selected');
                    window.removeEventListener('afterprint', cleanup);
                };

                window.addEventListener('afterprint', cleanup);
                window.print();
            });
        });
    });
</script>
@endpush
