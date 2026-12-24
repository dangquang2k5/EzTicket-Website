<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Thông báo hủy sự kiện #{{ $order->order_code }}</title>
</head>
@php
    $isFreeOrder = ((int) $order->total_amount) === 0 || $order->payment_method === 'free';
@endphp
<body style="font-family: Arial, Helvetica, sans-serif; background-color: #f4f6f9; color: #333; padding: 20px;">
    <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid #e5e7eb;">
        <div style="background: #dc2626; color: #ffffff; padding: 24px; text-align: center;">
            <h1 style="margin: 0 0 6px 0; font-size: 22px;">THÔNG BÁO HỦY SỰ KIỆN</h1>
            <p style="margin: 0; font-size: 14px; opacity: 0.9;">
                {{ $isFreeOrder ? "Đơn đăng ký vé miễn phí #{$order->order_code} đã được hủy hiệu lực" : "Đơn hàng #{$order->order_code} đã được chuyển sang trạng thái Hoàn tiền" }}
            </p>
        </div>
        <div style="padding: 24px; line-height: 1.6; font-size: 14px;">
            <p>Xin chào <strong>{{ $order->customer_name }}</strong>,</p>
            <p>Chúng tôi rất tiếc phải thông báo sự kiện <strong>{{ $event->title }}</strong> (dự kiến diễn ra lúc {{ $event->start_time?->format('H:i - d/m/Y') }}) đã bị hủy.</p>
            <div style="background: #fef2f2; border-left: 4px solid #dc2626; padding: 12px 16px; margin: 16px 0; border-radius: 4px;">
                <strong>Mã đơn hàng:</strong> {{ $order->order_code }}<br>
                @if (! $isFreeOrder)
                    <strong>Số tiền hoàn trả:</strong> {{ number_format((int) $order->refunded_amount > 0 ? $order->refunded_amount : $order->total_amount, 0, ',', '.') }} đ<br>
                @endif
                <strong>Trạng thái đơn hàng:</strong> {{ $order->statusLabel() }}
            </div>
            <p>Các mã vé điện tử chưa sử dụng thuộc sự kiện này đã được vô hiệu hóa. Bạn có thể kiểm tra chi tiết trạng thái đơn hàng tại tài khoản của mình trên hệ thống EventTicket.</p>
            <p style="text-align: center; margin-top: 24px;">
                <a href="{{ route('orders.show', $order->order_code) }}" style="display: inline-block; background: #4f46e5; color: #fff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: bold;">Xem Chi Tiết Đơn Hàng</a>
            </p>
        </div>
    </div>
</body>
</html>
