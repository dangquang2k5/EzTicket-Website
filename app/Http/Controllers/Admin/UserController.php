<?php

namespace App\Http\Controllers\Admin;

use App\Enums\EventStatus;
use App\Enums\OrderStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UserUpdateRequest;
use App\Models\Order;
use App\Models\User;
use App\Services\OrderService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\View\View;

class UserController extends Controller
{
    public function index(Request $request): View
    {
        $query = User::query()->latest();

        if ($request->filled('role')) {
            $query->where('role', $request->role);
        }

        if ($request->filled('q')) {
            $keyword = addcslashes(trim((string) $request->q), '%_\\');
            $query->where(function ($q) use ($keyword) {
                $q->where('name', 'like', "%{$keyword}%")
                    ->orWhere('email', 'like', "%{$keyword}%")
                    ->orWhere('phone', 'like', "%{$keyword}%");
            });
        }

        $users = $query->paginate(10)->withQueryString();

        return view('admin.users.index', compact('users'));
    }

    public function edit(User $user): View
    {
        return view('admin.users.edit', compact('user'));
    }

    public function update(UserUpdateRequest $request, User $user, OrderService $orderService): RedirectResponse
    {
        $currentAdmin = $request->user();

        if ($currentAdmin->id === $user->id) {
            if (! $request->boolean('is_active')) {
                return back()->with('error', 'Bạn không thể tự khóa tài khoản quản trị viên của chính mình.');
            }
            if ($request->role !== UserRole::ADMIN->value) {
                return back()->with('error', 'Bạn không thể tự hạ quyền quản trị viên của chính mình.');
            }
        }

        if ($user->isOrganizer() && $request->role !== UserRole::ORGANIZER->value && $user->events()->withTrashed()->exists()) {
            return back()->withInput()->with(
                'error',
                "Không thể đổi vai trò của Ban tổ chức '{$user->name}' vì tài khoản này đã sở hữu dữ liệu sự kiện trên hệ thống."
            );
        }

        $willDeactivateOrganizer = $user->isOrganizer() && ! $request->boolean('is_active');

        if ($willDeactivateOrganizer) {
            $activePublishedCount = $user->events()->published()->notEnded()->count();
            if ($activePublishedCount > 0) {
                return back()->withInput()->with(
                    'error',
                    "Không thể khóa hoặc hạ quyền Ban tổ chức '{$user->name}' vì đang có {$activePublishedCount} sự kiện đang mở bán công khai. Vui lòng hủy các sự kiện đó trước để đảm bảo quyền lợi khách hàng."
                );
            }

            $user->events()
                ->where('status', EventStatus::PENDING)
                ->update([
                    'status' => EventStatus::DRAFT->value,
                    'rejection_reason' => 'Tài khoản Ban tổ chức đã bị khóa hoặc thay đổi vai trò.',
                ]);
        }

        $data = $request->safe()->except(['new_password', 'new_password_confirmation']);
        if ($request->filled('new_password')) {
            $data['password'] = Hash::make((string) $request->input('new_password'));
        }

        $user->update($data);

        if (! $user->is_active || $user->isAdmin()) {
            $this->releasePendingOrdersOfUser($user, $orderService);
        }

        return redirect()->route('admin.users.index')
            ->with('success', "Cập nhật thông tin người dùng '{$user->name}' thành công.");
    }

    public function toggle(Request $request, User $user, OrderService $orderService): RedirectResponse
    {
        $currentAdmin = $request->user();

        if ($currentAdmin->id === $user->id) {
            return back()->with('error', 'Bạn không thể tự khóa tài khoản của chính mình.');
        }

        if ($user->is_active && $user->isOrganizer()) {
            $activePublishedCount = $user->events()->published()->notEnded()->count();
            if ($activePublishedCount > 0) {
                return back()->with(
                    'error',
                    "Không thể khóa tài khoản Ban tổ chức '{$user->name}' khi đang có {$activePublishedCount} sự kiện đang mở bán công khai. Vui lòng hủy các sự kiện đó trước."
                );
            }

            $user->events()
                ->where('status', EventStatus::PENDING)
                ->update([
                    'status' => EventStatus::DRAFT->value,
                    'rejection_reason' => 'Tài khoản Ban tổ chức đã bị tạm khóa.',
                ]);
        }

        $user->is_active = ! $user->is_active;
        $user->save();

        if (! $user->is_active) {
            $this->releasePendingOrdersOfUser($user, $orderService);
        }

        $actionText = $user->is_active ? 'kích hoạt' : 'khóa';

        return back()->with('success', "Đã {$actionText} tài khoản của '{$user->name}' thành công.");
    }

    private function releasePendingOrdersOfUser(User $user, OrderService $orderService): void
    {
        $pendingOrders = Order::where('user_id', $user->id)
            ->where('status', OrderStatus::PENDING)
            ->get();

        foreach ($pendingOrders as $pendingOrder) {
            try {
                $orderService->cancelOrder($pendingOrder);
            } catch (\Throwable) {
                // Ignore if already cancelled concurrently
            }
        }
    }
}
