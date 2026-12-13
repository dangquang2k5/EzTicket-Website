@extends('layouts.panel')

@section('title', 'Soát Vé Tại Cổng (Check-in)')
@section('page_title', 'Hệ Thống Soát Vé Điện Tử Tại Cổng')

@section('content')
<div class="row justify-content-center">
    <div class="col-lg-8">
        <!-- Checkin Input Form Card -->
        <div class="card border-0 shadow-sm rounded-3 p-4 p-md-5 mb-4">
            <div class="text-center mb-4">
                <div class="rounded-circle bg-primary bg-opacity-10 text-primary d-inline-flex align-items-center justify-content-center mb-3 shadow-sm" style="width: 72px; height: 72px;">
                    <i class="bi bi-qr-code-scan fs-1"></i>
                </div>
                <h3 class="fw-bold text-dark mb-1">Soát Vé Vào Cửa</h3>
                <p class="text-muted small mb-0">Quét mã QR bằng camera hoặc nhập mã vé dạng <code>TKT-XXXXXXXXXX</code> để kiểm tra tính hợp lệ</p>
            </div>

            @include('partials.form-errors')

            <form method="POST" action="{{ route('organizer.checkin.store') }}" id="checkin-form">
                @csrf
                <input type="hidden" name="checkin_source" id="checkin_source" value="manual">

                <!-- Event Gate Selection -->
                <div class="mb-3 text-start">
                    <label for="checkin_event_id" class="form-label fw-semibold">
                        <i class="bi bi-calendar-check me-1 text-primary"></i>Sự kiện đang trực cổng soát vé
                    </label>
                    <select name="event_id" id="checkin_event_id" class="form-select">
                        <option value="">-- Tất cả sự kiện đang mở của tôi --</option>
                        @foreach (($checkinEvents ?? []) as $ev)
                            @php
                                $stat = $eventStats[$ev->id] ?? ['checked_in' => 0, 'total_valid_and_used' => 0];
                            @endphp
                            <option value="{{ $ev->id }}"
                                    data-title="{{ $ev->title }}"
                                    {{ (string) old('event_id', $selectedEventId ?? '') === (string) $ev->id ? 'selected' : '' }}>
                                {{ $ev->title }} ({{ $ev->start_time->format('H:i d/m/Y') }}) — Đã soát: {{ $stat['checked_in'] }}/{{ $stat['total_valid_and_used'] }} vé
                            </option>
                        @endforeach
                    </select>
                    <div class="form-text small text-muted">
                        Chọn đúng sự kiện đang diễn ra để tránh quét nhầm làm mất hiệu lực vé của sự kiện khác.
                    </div>
                </div>

                <div class="mb-3">
                    <label for="ticket_code" class="form-label fw-semibold text-start d-block">
                        <i class="bi bi-upc-scan me-1 text-primary"></i>Mã vé / Nội dung mã QR
                    </label>
                    <div class="input-group input-group-lg shadow-sm">
                        <span class="input-group-text bg-light"><i class="bi bi-upc-scan text-muted"></i></span>
                        <input type="text"
                               name="ticket_code"
                               id="ticket_code"
                               class="form-control ticket-code-font text-center fs-5 @error('ticket_code') is-invalid @enderror"
                               placeholder="TKT-ABC123XYZ"
                               value="{{ old('ticket_code') }}"
                               required
                               autofocus
                               autocomplete="off">
                    </div>
                    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-2">
                        <div class="form-text text-muted text-start mb-0">
                            Hỗ trợ nhập tay <code>TKT-...</code> hoặc chuỗi JSON QR có nhúng chữ ký số HMAC-SHA256.
                        </div>
                        <div class="form-check mb-0">
                            <input class="form-check-input" type="checkbox" name="allow_early_checkin" id="allow_early_checkin" value="1" {{ old('allow_early_checkin', $allowEarlyCheckin ?? false) ? 'checked' : '' }}>
                            <label class="form-check-label small text-secondary" for="allow_early_checkin">
                                Cho phép soát vé sớm (trước khung 6 giờ mở cổng)
                            </label>
                        </div>
                    </div>
                </div>

                <div class="d-flex align-items-center gap-2 my-3">
                    <hr class="flex-grow-1 my-0">
                    <small class="text-muted text-uppercase" style="letter-spacing: 1px;">hoặc</small>
                    <hr class="flex-grow-1 my-0">
                </div>

                <div class="border rounded-3 bg-light p-3 p-md-4">
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <div>
                            <h6 class="fw-bold text-dark mb-1"><i class="bi bi-camera-video me-1 text-primary"></i>Quét mã QR bằng Camera</h6>
                            <p class="text-muted small mb-0">Dùng webcam / camera điện thoại để soát vé nhanh tại cổng.</p>
                        </div>
                        <div class="d-flex gap-2">
                            <button type="button" id="btn-start-camera" class="btn btn-outline-primary">
                                <i class="bi bi-camera-video-fill me-1"></i> Bật camera
                            </button>
                            <button type="button" id="btn-stop-camera" class="btn btn-outline-danger d-none">
                                <i class="bi bi-stop-circle me-1"></i> Tắt camera
                            </button>
                        </div>
                    </div>

                    <div id="camera-alert" class="alert alert-warning small mt-3 mb-0 d-none" role="alert"></div>

                    <div id="qr-reader" class="mt-3 rounded-3 overflow-hidden bg-white d-none"></div>

                    <div class="form-text text-muted mt-2">
                        Trình duyệt chỉ cấp quyền camera khi chạy qua <code>http://localhost:8000</code> hoặc kết nối HTTPS.
                        Nếu camera không khả dụng, hãy nhập mã vé bằng tay ở ô phía trên.
                    </div>
                </div>

                <div class="d-grid gap-2 col-md-8 mx-auto mt-4">
                    <button type="submit" id="btn-manual-checkin" class="btn btn-primary py-3 fs-5 fw-bold shadow-sm">
                        <i class="bi bi-check2-circle me-1"></i> Xác Nhận Check-in
                    </button>
                </div>
            </form>
        </div>

        <!-- Checkin Result Card if Success -->
        @if (session('success_ticket'))
            @php($ticket = session('success_ticket'))
            <div id="server-checkin-result" class="card border-success border-2 shadow-sm rounded-3 p-4 mb-4 bg-success bg-opacity-10">
                <div class="d-flex align-items-start gap-3">
                    <div class="text-success fs-1">
                        <i class="bi bi-check-circle-fill"></i>
                    </div>
                    <div class="flex-grow-1">
                        <span class="badge bg-success fs-6 px-3 py-1 mb-2">HỢP LỆ & CHECK-IN THÀNH CÔNG</span>
                        <h4 class="fw-bold text-dark mb-1">{{ $ticket['event_title'] }}</h4>

                        <div class="p-3 bg-white rounded-3 border my-3">
                            <div class="row g-2 small">
                                <div class="col-sm-6">
                                    <span class="text-muted d-block">Mã vé:</span>
                                    <span class="ticket-code-font fs-5 text-primary fw-bold">{{ $ticket['ticket_code'] }}</span>
                                </div>
                                <div class="col-sm-6">
                                    <span class="text-muted d-block">Loại vé:</span>
                                    <strong class="text-dark fs-6">{{ $ticket['ticket_type_name'] }}</strong>
                                    @if ($ticket['zone'])
                                        <span class="badge bg-secondary-subtle text-secondary-emphasis border ms-1">{{ $ticket['zone'] }}</span>
                                    @endif
                                </div>
                                <div class="col-sm-6">
                                    <span class="text-muted d-block">Người tham dự:</span>
                                    <strong class="text-dark">{{ $ticket['customer_name'] }}</strong> ({{ $ticket['customer_phone'] ?: 'N/A' }})
                                </div>
                                <div class="col-sm-6">
                                    <span class="text-muted d-block">Thời điểm soát vé:</span>
                                    <span class="text-success fw-bold">{{ $ticket['checked_in_at'] }}</span>
                                </div>
                                <div class="col-sm-6">
                                    <span class="text-muted d-block">Nhân viên soát vé:</span>
                                    <strong class="text-dark">{{ $ticket['checked_in_by'] }}</strong>
                                </div>
                                <div class="col-sm-6">
                                    <span class="text-muted d-block">Phương thức xác thực:</span>
                                    @if ($ticket['qr_signature_valid'])
                                        <span class="badge bg-success-subtle text-success-emphasis border border-success-subtle">
                                            <i class="bi bi-shield-check me-1"></i>QR ký số HMAC-SHA256 hợp lệ
                                        </span>
                                    @else
                                        <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle">
                                            <i class="bi bi-keyboard me-1"></i>Nhập mã thủ công (Chưa quét QR)
                                        </span>
                                    @endif
                                </div>
                            </div>
                        </div>

                        <small class="text-muted">Đơn hàng liên quan: <code>{{ $ticket['order_code'] }}</code> - Đã thanh toán</small>
                    </div>
                </div>
            </div>
        @endif
        <!-- Dynamic AJAX Checkin Result Container (Continuous Camera Mode) -->
        <div id="live-checkin-result"></div>
    </div>
</div>
@endsection

@push('scripts')
<script src="{{ asset('js/html5-qrcode.min.js') }}"></script>
<script>
    document.addEventListener('DOMContentLoaded', function () {
        const form = document.getElementById('checkin-form');
        const input = document.getElementById('ticket_code');
        const sourceInput = document.getElementById('checkin_source');
        const eventSelect = document.getElementById('checkin_event_id');
        const startButton = document.getElementById('btn-start-camera');
        const stopButton = document.getElementById('btn-stop-camera');
        const manualSubmitButton = document.getElementById('btn-manual-checkin');
        const reader = document.getElementById('qr-reader');
        const alertBox = document.getElementById('camera-alert');
        const liveResult = document.getElementById('live-checkin-result');

        let scanner = null;
        let isHandlingResult = false;
        let lastScannedPayload = '';
        let lastScannedTime = 0;

        const clearPreviousServerMessages = function () {
            document.getElementById('server-checkin-result')?.remove();
            document.querySelectorAll('.main-container > .alert').forEach(function (el) {
                el.remove();
            });
        };

        input.addEventListener('input', function () {
            if (sourceInput) {
                sourceInput.value = 'manual';
            }
        });

        const escapeHtml = function (str) {
            const div = document.createElement('div');
            div.textContent = str == null ? '' : String(str);
            return div.innerHTML;
        };

        const showAlert = function (message) {
            alertBox.textContent = message;
            alertBox.classList.remove('d-none');
        };

        const hideAlert = function () {
            alertBox.classList.add('d-none');
            alertBox.textContent = '';
        };

        const renderLiveSuccess = function (ticket, message) {
            if (!liveResult) {
                return;
            }
            const zoneBadge = ticket.zone
                ? '<span class="badge bg-secondary-subtle text-secondary-emphasis border ms-1">' + escapeHtml(ticket.zone) + '</span>'
                : '';
            const sigBadge = ticket.qr_signature_valid
                ? '<span class="badge bg-success-subtle text-success-emphasis border border-success-subtle"><i class="bi bi-shield-check me-1"></i>QR ký số HMAC-SHA256 hợp lệ</span>'
                : '<span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle"><i class="bi bi-keyboard me-1"></i>Nhập mã thủ công</span>';

            liveResult.innerHTML =
                '<div class="card border-success border-2 shadow-sm rounded-3 p-4 mb-4 bg-success bg-opacity-10">' +
                    '<div class="d-flex align-items-start gap-3">' +
                        '<div class="text-success fs-1"><i class="bi bi-check-circle-fill"></i></div>' +
                        '<div class="flex-grow-1">' +
                            '<span class="badge bg-success fs-6 px-3 py-1 mb-2">HỢP LỆ & CHECK-IN THÀNH CÔNG</span>' +
                            '<div class="small text-success fw-semibold mb-1">' + escapeHtml(message) + '</div>' +
                            '<h4 class="fw-bold text-dark mb-1">' + escapeHtml(ticket.event_title) + '</h4>' +
                            '<div class="p-3 bg-white rounded-3 border my-3"><div class="row g-2 small">' +
                                '<div class="col-sm-6"><span class="text-muted d-block">Mã vé:</span><span class="ticket-code-font fs-5 text-primary fw-bold">' + escapeHtml(ticket.ticket_code) + '</span></div>' +
                                '<div class="col-sm-6"><span class="text-muted d-block">Loại vé:</span><strong class="text-dark fs-6">' + escapeHtml(ticket.ticket_type_name) + '</strong>' + zoneBadge + '</div>' +
                                '<div class="col-sm-6"><span class="text-muted d-block">Người tham dự:</span><strong class="text-dark">' + escapeHtml(ticket.customer_name) + '</strong> (' + escapeHtml(ticket.customer_phone || 'N/A') + ')</div>' +
                                '<div class="col-sm-6"><span class="text-muted d-block">Thời điểm soát vé:</span><span class="text-success fw-bold">' + escapeHtml(ticket.checked_in_at) + '</span></div>' +
                                '<div class="col-sm-6"><span class="text-muted d-block">Nhân viên soát vé:</span><strong class="text-dark">' + escapeHtml(ticket.checked_in_by) + '</strong></div>' +
                                '<div class="col-sm-6"><span class="text-muted d-block">Phương thức xác thực:</span>' + sigBadge + '</div>' +
                            '</div></div>' +
                            '<small class="text-muted">Đơn hàng liên quan: <code>' + escapeHtml(ticket.order_code) + '</code> - Camera vẫn đang bật để quét khách tiếp theo</small>' +
                        '</div>' +
                    '</div>' +
                '</div>';
        };

        const renderLiveError = function (message) {
            if (!liveResult) {
                return;
            }
            liveResult.innerHTML =
                '<div class="card border-danger border-2 shadow-sm rounded-3 p-4 mb-4 bg-danger bg-opacity-10">' +
                    '<div class="d-flex align-items-center gap-3">' +
                        '<div class="text-danger fs-1"><i class="bi bi-x-octagon-fill"></i></div>' +
                        '<div>' +
                            '<span class="badge bg-danger fs-6 px-3 py-1 mb-1">TỪ CHỐI CHECK-IN</span>' +
                            '<div class="fw-bold text-dark mt-1">' + escapeHtml(message) + '</div>' +
                            '<small class="text-muted">Camera vẫn đang hoạt động — vui lòng đưa mã QR tiếp theo vào khung quét.</small>' +
                        '</div>' +
                    '</div>' +
                '</div>';
        };

        const stopCamera = async function () {
            if (scanner === null) {
                return;
            }

            try {
                await scanner.stop();
                scanner.clear();
            } catch (error) {
                // Camera may already be stopped by the browser.
            }

            scanner = null;
            reader.classList.add('d-none');
            startButton.disabled = false;
            startButton.classList.remove('d-none');
            stopButton.classList.add('d-none');
        };

        const onScanSuccess = async function (decodedText) {
            const now = Date.now();
            if (isHandlingResult) {
                return;
            }
            if (decodedText === lastScannedPayload && (now - lastScannedTime) < 4000) {
                return;
            }

            isHandlingResult = true;
            lastScannedPayload = decodedText;
            clearPreviousServerMessages();

            if (manualSubmitButton) {
                manualSubmitButton.disabled = true;
            }
            if (sourceInput) {
                sourceInput.value = 'qr';
            }
            input.value = decodedText;

            try {
                const formData = new FormData(form);
                const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';

                const response = await fetch(form.action, {
                    method: 'POST',
                    headers: {
                        'Accept': 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                        'X-CSRF-TOKEN': csrfToken
                    },
                    body: formData
                });

                if (response.status === 419 || response.status === 401) {
                    renderLiveError('Phiên làm việc đã hết hạn. Hệ thống đang tự động làm mới trang...');
                    setTimeout(function () {
                        window.location.reload();
                    }, 1200);
                    return;
                }

                const payload = await response.json();
                input.value = '';
                if (sourceInput) {
                    sourceInput.value = 'manual';
                }

                if (response.ok && payload.ok) {
                    renderLiveSuccess(payload.ticket, payload.message);
                    if (eventSelect && payload.stats && payload.ticket && payload.ticket.event_id) {
                        const opt = eventSelect.querySelector('option[value="' + payload.ticket.event_id + '"]');
                        if (opt) {
                            opt.textContent = opt.textContent.replace(/Đã soát:\s*\d+\/\d+\s*vé/, 'Đã soát: ' + payload.stats.checked_in + '/' + payload.stats.total_valid_and_used + ' vé');
                        }
                    }
                } else {
                    const errMsg = payload.message || (payload.errors && payload.errors.ticket_code ? payload.errors.ticket_code[0] : 'Không thể xác thực mã QR.');
                    renderLiveError(errMsg);
                }
            } catch (err) {
                input.value = '';
                if (sourceInput) {
                    sourceInput.value = 'manual';
                }
                renderLiveError('Kết nối mạng gián đoạn hoặc máy chủ không phản hồi. Vui lòng thử quét lại.');
            } finally {
                lastScannedTime = Date.now();
                if (manualSubmitButton) {
                    manualSubmitButton.disabled = false;
                }
                setTimeout(function () {
                    isHandlingResult = false;
                }, 1200);
            }
        };

        startButton.addEventListener('click', async function () {
            if (scanner !== null) {
                return;
            }

            hideAlert();
            startButton.disabled = true;

            if (typeof Html5Qrcode === 'undefined') {
                startButton.disabled = false;
                showAlert('Không tải được thư viện quét QR (public/js/html5-qrcode.min.js). Vui lòng nhập mã vé bằng tay.');
                return;
            }

            reader.classList.remove('d-none');
            scanner = new Html5Qrcode('qr-reader');

            try {
                await scanner.start(
                    { facingMode: 'environment' },
                    { fps: 10, qrbox: { width: 250, height: 250 } },
                    onScanSuccess,
                    function () {
                        // Ignore per-frame decode failures while the camera is warming up.
                    }
                );

                startButton.classList.add('d-none');
                stopButton.classList.remove('d-none');
            } catch (error) {
                reader.classList.add('d-none');
                await stopCamera();
                showAlert('Không mở được camera: ' + (error && error.message ? error.message : error) + '. Hãy nhập mã vé bằng tay.');
            }
        });

        stopButton.addEventListener('click', function () {
            stopCamera();
        });
    });
</script>
@endpush
