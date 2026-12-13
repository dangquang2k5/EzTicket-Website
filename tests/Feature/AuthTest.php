<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Mail\PasswordResetMail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_register_successfully(): void
    {
        $response = $this->post(route('register.store'), [
            'name' => 'Nguyễn Văn Test',
            'email' => 'testuser@example.com',
            'phone' => '0988776655',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ]);

        $response->assertRedirect(route('home'));
        $this->assertAuthenticated();
        $this->assertDatabaseHas('users', [
            'email' => 'testuser@example.com',
            'role' => UserRole::CUSTOMER->value,
            'is_active' => true,
        ]);
    }

    public function test_user_can_login_with_valid_credentials(): void
    {
        $user = User::factory()->customer()->create([
            'email' => 'customer_login@example.com',
            'password' => bcrypt('secret123'),
        ]);

        $response = $this->post(route('login.store'), [
            'email' => 'customer_login@example.com',
            'password' => 'secret123',
        ]);

        $response->assertRedirect(route('home'));
        $this->assertAuthenticatedAs($user);
    }

    public function test_user_cannot_login_with_invalid_credentials(): void
    {
        User::factory()->create([
            'email' => 'valid@example.com',
            'password' => bcrypt('correct_password'),
        ]);

        $response = $this->from(route('login'))->post(route('login.store'), [
            'email' => 'valid@example.com',
            'password' => 'wrong_password',
        ]);

        $response->assertRedirect(route('login'));
        $response->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_locked_user_is_prevented_from_login(): void
    {
        User::factory()->inactive()->create([
            'email' => 'locked@example.com',
            'password' => bcrypt('password'),
        ]);

        $response = $this->from(route('login'))->post(route('login.store'), [
            'email' => 'locked@example.com',
            'password' => 'password',
        ]);

        $response->assertRedirect(route('login'));
        $response->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_authenticated_user_can_update_profile(): void
    {
        $user = User::factory()->customer()->create([
            'name' => 'Tên Ban Đầu',
            'phone' => '0911111111',
        ]);

        $this->actingAs($user)->get(route('home'))->assertStatus(200);
        $this->actingAs($user)->get(route('profile.edit'))->assertStatus(200);

        $response = $this->actingAs($user)->put(route('profile.update'), [
            'name' => 'Tên Mới Sau Cập Nhật',
            'phone' => '0999999999',
        ]);

        $response->assertSessionHas('success');
        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'name' => 'Tên Mới Sau Cập Nhật',
            'phone' => '0999999999',
        ]);
    }

    public function test_user_can_logout_safely(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->post(route('logout'));

        $response->assertRedirect(route('login'));
        $this->assertGuest();
    }

    public function test_user_can_register_as_organizer_and_reset_forgotten_password_and_locked_session_logs_out_on_home(): void
    {
        Mail::fake();

        // 1. Register as Organizer
        $regResponse = $this->post(route('register.store'), [
            'name' => 'BTC Mới',
            'email' => 'new_org@example.com',
            'phone' => '0912345678',
            'account_type' => 'organizer',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ]);
        $regResponse->assertRedirect(route('organizer.dashboard'));
        $organizer = User::where('email', 'new_org@example.com')->firstOrFail();
        $this->assertTrue($organizer->isOrganizer());

        // 2. If Admin locks active session user, visiting public homepage logs them out immediately
        $organizer->update(['is_active' => false]);
        $this->app['auth']->forgetGuards();
        $this->get(route('home'))->assertRedirect(route('login'));
        $this->assertGuest();

        // 3. Unlock and test Forgot / Reset Password flow
        $organizer->update(['is_active' => true]);
        $this->post(route('password.email'), ['email' => 'new_org@example.com'])
            ->assertSessionHas('success');

        $resetUrl = null;
        Mail::assertSent(PasswordResetMail::class, function (PasswordResetMail $mail) use (&$resetUrl): bool {
            $resetUrl = $mail->resetUrl;

            return true;
        });
        $this->assertNotNull($resetUrl);

        $pathParts = explode('/', (string) parse_url((string) $resetUrl, PHP_URL_PATH));
        $token = end($pathParts);

        $this->post(route('password.update'), [
            'token' => $token,
            'email' => 'new_org@example.com',
            'password' => 'newsecret999',
            'password_confirmation' => 'newsecret999',
        ])->assertRedirect(route('login'));

        $this->post(route('login.store'), [
            'email' => 'new_org@example.com',
            'password' => 'newsecret999',
        ])->assertRedirect(route('organizer.dashboard'));
    }

    public function test_login_ignores_mismatched_role_intended_url_normalizes_email_and_rejects_digitless_phone(): void
    {
        // 1. Digit-less phone string is rejected
        $this->post(route('register.store'), [
            'name' => 'Khách Sai SĐT',
            'email' => 'badphone@example.com',
            'phone' => '----------',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])->assertSessionHasErrors('phone');

        // 2. Uppercase email is normalized to lowercase on registration
        $this->post(route('register.store'), [
            'name' => 'Khách Hoa Thường',
            'email' => '  MixedCaseUser@Example.COM ',
            'phone' => '0912345678',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])->assertRedirect(route('home'));

        $this->assertDatabaseHas('users', [
            'email' => 'mixedcaseuser@example.com',
        ]);

        $this->post(route('logout'));

        // 3. Stale /organizer intended URL does not trap a Customer into 403 Forbidden after login
        $this->withSession(['url.intended' => url('/organizer/events')])
            ->post(route('login.store'), [
                'email' => 'MIXEDCASEUSER@EXAMPLE.COM',
                'password' => 'password123',
            ])
            ->assertRedirect(route('home'));
    }
}
