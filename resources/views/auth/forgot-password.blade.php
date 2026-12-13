@extends('layouts.app')

@section('title', 'Quên Mật Khẩu')

@section('content')
<div class="row justify-content-center py-4">
    <div class="col-md-6 col-lg-5">
        <div class="card card-custom border-0 shadow-sm p-4 p-md-5">
            <div class="text-center mb-4">
                <div class="bg-primary text-white rounded-circle d-inline-flex align-items-center justify-content-center mb-3 shadow-sm" style="width: 56px; height: 56px;">
                    <i class="bi bi-key-fill fs-3"></i>
                </div>
                <h3 class="fw-bold mb-1">Quên Mật Khẩu?</h3>
                <p class="text-muted small">Nhập địa chỉ email đăng ký tài khoản, chúng tôi sẽ gửi liên kết đặt lại mật khẩu cho bạn.</p>
            </div>

            @include('partials.form-errors')

            <form method="POST" action="{{ route('password.email') }}">
                @csrf

                <div class="mb-4">
                    <label for="email" class="form-label fw-semibold">Địa chỉ Email <span class="text-danger">*</span></label>
                    <div class="input-group">
                        <span class="input-group-text bg-light border-end-0"><i class="bi bi-envelope text-muted"></i></span>
                        <input type="email" class="form-control border-start-0 @error('email') is-invalid @enderror" id="email" name="email" value="{{ old('email') }}" required autofocus placeholder="name@example.com">
                    </div>
                </div>

                <button type="submit" class="btn btn-primary-custom w-100 py-2 fs-6">
                    <i class="bi bi-send me-1"></i> Gửi Liên Kết Đặt Lại Mật Khẩu
                </button>
            </form>

            <div class="mt-4 pt-3 border-top text-center small text-muted">
                Đã nhớ mật khẩu? <a href="{{ route('login') }}" class="fw-bold text-primary text-decoration-none">Quay lại đăng nhập</a>
            </div>
        </div>
    </div>
</div>
@endsection
