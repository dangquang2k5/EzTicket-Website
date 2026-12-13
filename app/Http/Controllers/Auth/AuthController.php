<?php

namespace App\Http\Controllers\Auth;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\View\View;

class AuthController extends Controller
{
    public function showRegister(Request $request): View
    {
        $this->storeIntendedRedirect($request);

        return view('auth.register');
    }

    public function register(RegisterRequest $request): RedirectResponse
    {
        $this->storeIntendedRedirect($request);

        $role = $request->input('account_type') === UserRole::ORGANIZER->value
            ? UserRole::ORGANIZER
            : UserRole::CUSTOMER;

        $user = User::create([
            'name' => $request->name,
            'email' => $request->email,
            'password' => Hash::make($request->password),
            'phone' => $request->phone,
            'role' => $role,
            'is_active' => true,
        ]);

        Auth::login($user);
        $request->session()->regenerate();

        if ($user->isOrganizer()) {
            return $this->redirectByRole($request, $user, route('organizer.dashboard'))
                ->with('success', 'Đăng ký tài khoản Ban tổ chức thành công! Hãy bắt đầu tạo sự kiện đầu tiên của bạn.');
        }

        return $this->redirectByRole($request, $user, route('home'))
            ->with('success', 'Đăng ký tài khoản thành công! Chào mừng bạn đến với hệ thống.');
    }

    public function showLogin(Request $request): View
    {
        $this->storeIntendedRedirect($request);

        return view('auth.login');
    }

    public function login(LoginRequest $request): RedirectResponse
    {
        $this->storeIntendedRedirect($request);

        $credentials = $request->only('email', 'password');
        $remember = $request->boolean('remember');

        if (Auth::attempt($credentials, $remember)) {
            /** @var User $authUser */
            $authUser = Auth::user();

            if (! $authUser->is_active) {
                Auth::logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();

                return back()->withInput($request->only('email'))
                    ->withErrors(['email' => 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ ban quản trị.']);
            }

            $request->session()->regenerate();

            if ($authUser->isAdmin()) {
                return $this->redirectByRole($request, $authUser, route('admin.dashboard'))
                    ->with('success', 'Đăng nhập thành công với quyền Quản trị viên.');
            }

            if ($authUser->isOrganizer()) {
                return $this->redirectByRole($request, $authUser, route('organizer.dashboard'))
                    ->with('success', 'Đăng nhập thành công với quyền Ban tổ chức.');
            }

            return $this->redirectByRole($request, $authUser, route('home'))
                ->with('success', 'Đăng nhập thành công.');
        }

        return back()->withInput($request->only('email'))
            ->withErrors(['email' => 'Email hoặc mật khẩu không chính xác.']);
    }

    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login')->with('success', 'Bạn đã đăng xuất an toàn khỏi hệ thống.');
    }

    private function redirectByRole(Request $request, User $user, string $defaultUrl): RedirectResponse
    {
        $intended = (string) $request->session()->pull('url.intended', '');
        if ($intended === '') {
            return redirect()->to($defaultUrl);
        }

        $path = '/'.ltrim((string) parse_url($intended, PHP_URL_PATH), '/');
        $isAdminPath = $path === '/admin' || str_starts_with($path, '/admin/');
        $isOrganizerPath = $path === '/organizer' || str_starts_with($path, '/organizer/');

        if ($user->isAdmin() && $isOrganizerPath) {
            return redirect()->to($defaultUrl);
        }

        if ($user->isOrganizer() && $isAdminPath) {
            return redirect()->to($defaultUrl);
        }

        if ($user->isCustomer() && ($isAdminPath || $isOrganizerPath)) {
            return redirect()->to($defaultUrl);
        }

        return redirect()->to($intended);
    }

    private function storeIntendedRedirect(Request $request): void
    {
        $target = trim((string) $request->input('redirect', ''));
        if ($target === '') {
            return;
        }

        $appUrl = rtrim(url('/'), '/');
        $isRelative = str_starts_with($target, '/') && ! str_starts_with($target, '//');
        $isSameOrigin = str_starts_with($target, $appUrl.'/') || $target === $appUrl;

        if ($isRelative || $isSameOrigin) {
            $request->session()->put('url.intended', $target);
        }
    }
}
