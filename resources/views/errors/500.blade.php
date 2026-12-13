<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>500 - Lỗi Máy Chủ - EventTicket</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">
</head>
<body class="bg-light d-flex align-items-center min-vh-100">
    <div class="container">
        <div class="row justify-content-center py-5 text-center">
            <div class="col-md-7 col-lg-5">
                <div class="card border-0 rounded-4 p-5 shadow-sm bg-white">
                    <div class="text-danger mb-3">
                        <i class="bi bi-exclamation-triangle" style="font-size: 4rem;"></i>
                    </div>
                    <h1 class="display-5 fw-bold text-dark mb-2">500</h1>
                    <h4 class="fw-semibold text-secondary mb-3">Đã Xảy Ra Lỗi Máy Chủ</h4>
                    <p class="text-muted mb-4">
                        Hệ thống đang gặp sự cố tạm thời trong quá trình xử lý yêu cầu của bạn. Vui lòng thử lại sau ít phút.
                    </p>
                    <div class="d-flex justify-content-center gap-2">
                        <a href="{{ url('/') }}" class="btn btn-primary px-4 fw-semibold">
                            <i class="bi bi-house-door me-1"></i> Về Trang Chủ
                        </a>
                    </div>
                </div>
            </div>
        </div>
    </div>
</body>
</html>
