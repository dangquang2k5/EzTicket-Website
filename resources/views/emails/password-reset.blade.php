<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <title>Đặt lại mật khẩu tài khoản EventTicket</title>
</head>
<body style="font-family: Arial, Helvetica, sans-serif; background-color: #f4f6f9; color: #333; padding: 20px;">
    <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 8px; overflow: hidden; border: 1px solid #e5e7eb;">
        <div style="background: #4f46e5; color: #ffffff; padding: 24px; text-align: center;">
            <h1 style="margin: 0 0 6px 0; font-size: 22px;">EVENT TICKET</h1>
            <p style="margin: 0; font-size: 14px; opacity: 0.9;">Yêu cầu đặt lại mật khẩu tài khoản</p>
        </div>
        <div style="padding: 24px; line-height: 1.6; font-size: 14px;">
            <p>Xin chào <strong>{{ $user->name }}</strong>,</p>
            <p>Hệ thống nhận được yêu cầu đặt lại mật khẩu cho tài khoản gắn với địa chỉ email <strong>{{ $user->email }}</strong>.</p>
            <p style="text-align: center; margin: 24px 0;">
                <a href="{{ $resetUrl }}" style="display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: bold;">Đặt Lại Mật Khẩu Mới</a>
            </p>
            <p style="font-size: 13px; color: #64748b;">Liên kết này có hiệu lực trong vòng <strong>60 phút</strong>. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này, tài khoản của bạn vẫn an toàn.</p>
        </div>
    </div>
</body>
</html>
