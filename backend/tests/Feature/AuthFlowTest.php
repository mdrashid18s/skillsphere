<?php

namespace Tests\Feature;

use App\Models\EmailVerification;
use App\Models\User;
use App\Notifications\EmailOtpNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class AuthFlowTest extends TestCase
{
    use RefreshDatabase;

    private function signup(): void
    {
        $this->postJson('/api/v1/auth/signup', [
            'name' => 'Riya Sen',
            'mobile' => '98765 43210',
            'email' => 'Riya@Example.com',
            'password' => 'secret123',
            'password_confirmation' => 'secret123',
        ])->assertCreated()->assertJsonPath('data.email', 'riya@example.com');
    }

    /** Replace the emailed code with a known one (the real code is only stored hashed). */
    private function knownCode(string $code = '424242'): string
    {
        EmailVerification::query()->latest('id')->first()->update(['code_hash' => Hash::make($code)]);

        return $code;
    }

    public function test_signup_sends_otp_and_verification_creates_profile_and_token(): void
    {
        Notification::fake();
        $this->signup();

        $user = User::query()->where('email', 'riya@example.com')->firstOrFail();
        $this->assertNull($user->email_verified_at);
        Notification::assertSentTo($user, EmailOtpNotification::class);
        $this->assertDatabaseMissing('email_verifications', ['code_hash' => '']); // stored hashed

        $res = $this->postJson('/api/v1/auth/email/verify', ['email' => 'riya@example.com', 'code' => $this->knownCode()])
            ->assertOk()
            ->assertJsonStructure(['data' => ['token', 'user' => ['id', 'email', 'role'], 'profile' => ['userId']]]);

        $this->assertNotNull($user->fresh()->email_verified_at);
        $this->assertDatabaseHas('profiles', ['user_id' => $user->id]);

        $this->withToken($res->json('data.token'))->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.user.email', 'riya@example.com');
    }

    public function test_inline_verified_signup_creates_a_verified_account_that_can_save_its_profile(): void
    {
        Notification::fake();
        $this->postJson('/api/v1/auth/email/send-otp', ['email' => 'riya@example.com'])->assertOk();
        $this->postJson('/api/v1/auth/email/verify-code', ['email' => 'riya@example.com', 'code' => $this->knownCode()])->assertOk();

        $res = $this->postJson('/api/v1/auth/signup', [
            'name' => 'Riya Sen',
            'mobile' => '98765 43210',
            'email' => 'riya@example.com',
            'password' => 'secret123',
            'password_confirmation' => 'secret123',
        ])->assertCreated();

        $this->assertNotNull(User::query()->where('email', 'riya@example.com')->firstOrFail()->email_verified_at);

        $this->withToken($res->json('data.session.token'))
            ->patchJson('/api/v1/profile', ['targetExam' => 'JEE Main'])
            ->assertOk();
    }

    public function test_wrong_otp_is_rejected_and_locks_after_max_attempts(): void
    {
        Notification::fake();
        $this->signup();
        $this->knownCode('111111');

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/email/verify', ['email' => 'riya@example.com', 'code' => '000000'])->assertStatus(422)->assertJsonPath('code', 'otp_invalid');
        }
        // Even the right code is refused once locked.
        $this->postJson('/api/v1/auth/email/verify', ['email' => 'riya@example.com', 'code' => '111111'])->assertStatus(429)->assertJsonPath('code', 'otp_locked');
    }

    public function test_resend_is_throttled(): void
    {
        Notification::fake();
        $this->signup();
        $this->postJson('/api/v1/auth/email/resend', ['email' => 'riya@example.com'])->assertStatus(429)->assertJsonPath('code', 'otp_throttled');

        $this->travel(31)->seconds();
        $this->postJson('/api/v1/auth/email/resend', ['email' => 'riya@example.com'])->assertOk();
    }

    public function test_unverified_users_cannot_sign_in(): void
    {
        Notification::fake();
        $this->signup();
        $this->postJson('/api/v1/auth/signin', ['email' => 'riya@example.com', 'password' => 'secret123'])->assertStatus(403)->assertJsonPath('code', 'email_unverified');
    }

    public function test_signin_with_bad_password_fails(): void
    {
        User::factory()->create(['email' => 'a@b.co', 'password' => 'right-pass1']);
        $this->postJson('/api/v1/auth/signin', ['email' => 'a@b.co', 'password' => 'wrong'])->assertStatus(401)->assertJsonPath('code', 'invalid_credentials');
        $this->postJson('/api/v1/auth/signin', ['email' => 'a@b.co', 'password' => 'right-pass1'])->assertOk()->assertJsonStructure(['data' => ['token']]);
    }

    public function test_signup_validation_errors_use_the_error_envelope(): void
    {
        $this->postJson('/api/v1/auth/signup', ['email' => 'nope', 'password' => '1', 'password_confirmation' => '2'])
            ->assertStatus(422)
            ->assertJsonPath('code', 'validation_failed')
            ->assertJsonStructure(['message', 'errors' => ['name', 'mobile', 'email', 'password']]);
    }

    public function test_signup_rejects_digits_or_symbols_in_name_and_letters_in_mobile(): void
    {
        $base = ['name' => 'Riya Sen', 'mobile' => '9876543210', 'email' => 'riya@example.com', 'password' => 'secret123'];

        foreach (['Riya 2', 'Riya@Sen', 'Riya_Sen!'] as $name) {
            $this->postJson('/api/v1/auth/signup', ['name' => $name] + $base)->assertStatus(422)->assertJsonValidationErrors('name');
        }
        foreach (['98765abcde', '98765-4321', '12345', '5876543210'] as $mobile) {
            $this->postJson('/api/v1/auth/signup', ['mobile' => $mobile] + $base)->assertStatus(422)->assertJsonValidationErrors('mobile');
        }
        foreach (['riya@example', 'riya.example.com', 'riya@exa mple.com'] as $email) {
            $this->postJson('/api/v1/auth/signup', ['email' => $email] + $base)->assertStatus(422)->assertJsonValidationErrors('email');
        }
    }

    public function test_signup_needs_no_password_confirmation(): void
    {
        Notification::fake();
        $this->postJson('/api/v1/auth/signup', ['name' => 'Riya Sen', 'mobile' => '9876543210', 'email' => 'riya@example.com', 'password' => 'secret123'])->assertCreated();
    }

    public function test_correcting_a_wrong_email_replaces_the_unverified_signup(): void
    {
        Notification::fake();
        $base = ['name' => 'Riya Sen', 'mobile' => '9876543210', 'password' => 'secret123'];
        $this->postJson('/api/v1/auth/signup', $base + ['email' => 'riya@exmaple.com'])->assertCreated();
        $this->postJson('/api/v1/auth/signup', $base + ['email' => 'riya@example.com', 'previous_email' => 'riya@exmaple.com'])->assertCreated();

        $this->assertDatabaseMissing('users', ['email' => 'riya@exmaple.com']);
        $this->assertDatabaseHas('users', ['email' => 'riya@example.com', 'name' => 'Riya Sen']);
    }

    public function test_profile_date_of_birth_cannot_be_in_the_future_or_last_two_years(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user);

        $this->patchJson('/api/v1/profile', ['dateOfBirth' => now()->addDay()->toDateString()])->assertStatus(422)->assertJsonValidationErrors('dateOfBirth');
        $this->patchJson('/api/v1/profile', ['dateOfBirth' => now()->subYear()->toDateString()])->assertStatus(422)->assertJsonValidationErrors('dateOfBirth');
        $this->patchJson('/api/v1/profile', ['dateOfBirth' => '2012-05-14'])->assertOk()->assertJsonPath('data.profile.dateOfBirth', '2012-05-14');
        $this->patchJson('/api/v1/profile', ['name' => 'Riya 007'])->assertStatus(422)->assertJsonValidationErrors('name');
    }

    public function test_auto_generated_signup_password_can_be_changed_from_profile_without_current_password(): void
    {
        Notification::fake();
        $this->postJson('/api/v1/auth/email/send-otp', ['email' => 'riya@example.com'])->assertOk();
        $this->postJson('/api/v1/auth/email/verify-code', ['email' => 'riya@example.com', 'code' => $this->knownCode()])->assertOk();

        $res = $this->postJson('/api/v1/auth/signup', [
            'name' => 'Riya Sen',
            'mobile' => '9876543210',
            'email' => 'riya@example.com',
            'password' => 'Sk4mR9pQ2x',
            'password_confirmation' => 'Sk4mR9pQ2x',
            'auto_password' => true,
        ])->assertCreated()
            ->assertJsonPath('data.session.user.hasAutoPassword', true);

        $token = $res->json('data.session.token');

        // Student can set their own password directly without needing the auto-generated string.
        $this->withToken($token)
            ->putJson('/api/v1/auth/password', ['password' => 'mynewpass123'])
            ->assertNoContent();

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.hasAutoPassword', false);

        // Once customized, changing again strictly requires currentPassword.
        $this->withToken($token)
            ->putJson('/api/v1/auth/password', ['password' => 'another123'])
            ->assertStatus(422);
    }
}
