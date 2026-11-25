<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\Authentication\TwoFactorService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TwoFactorTest extends TestCase
{
    use RefreshDatabase;

    private function currentCode(string $secret): string
    {
        return app(TwoFactorService::class)->codeAt($secret, intdiv(now()->getTimestamp(), 30));
    }

    public function test_codes_match_the_rfc_6238_reference(): void
    {
        // RFC 6238 test secret "12345678901234567890" in base32; at T=59 s the 8-digit code is 94287082.
        $this->assertSame('287082', app(TwoFactorService::class)->codeAt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1));
    }

    public function test_admin_turns_on_two_step_sign_in_and_needs_the_code_to_sign_in(): void
    {
        $admin = User::factory()->superAdmin()->create(['password' => 'Admin@1234']);

        $setup = $this->actingAs($admin)->postJson('/api/v1/auth/2fa/setup')->assertOk()->json('data');
        $this->assertStringStartsWith('otpauth://totp/', $setup['otpauthUrl']);
        $this->postJson('/api/v1/auth/2fa/confirm', ['code' => '000000'])->assertStatus(422);
        $this->postJson('/api/v1/auth/2fa/confirm', ['code' => $this->currentCode($setup['secret'])])->assertOk()->assertJsonPath('data.enabled', true);
        $this->app['auth']->forgetGuards();

        // Password alone no longer gives a token.
        $challenge = $this->postJson('/api/v1/auth/signin', ['email' => $admin->email, 'password' => 'Admin@1234'])
            ->assertOk()->assertJsonPath('data.twoFactor', true)->assertJsonMissingPath('data.token')->json('data.challenge');

        $this->travel(31)->seconds();
        $this->postJson('/api/v1/auth/2fa/verify', ['challenge' => $challenge, 'code' => '123456'])->assertStatus(422);
        $code = $this->currentCode($setup['secret']);
        $this->postJson('/api/v1/auth/2fa/verify', ['challenge' => $challenge, 'code' => $code])
            ->assertOk()->assertJsonStructure(['data' => ['token']])->assertJsonPath('data.user.twoFactorEnabled', true);

        // The same code can't be used twice, and an old challenge expires.
        $this->postJson('/api/v1/auth/2fa/verify', ['challenge' => $challenge, 'code' => $code])->assertStatus(422);
        $this->travel(6)->minutes();
        $this->postJson('/api/v1/auth/2fa/verify', ['challenge' => $challenge, 'code' => $this->currentCode($setup['secret'])])->assertStatus(422)->assertJsonPath('code', 'two_factor_expired');
    }

    public function test_students_cannot_set_it_up_and_their_sign_in_is_unchanged(): void
    {
        $student = User::factory()->create(['password' => 'secret123']);

        $this->actingAs($student)->postJson('/api/v1/auth/2fa/setup')->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/auth/signin', ['email' => $student->email, 'password' => 'secret123'])->assertOk()->assertJsonStructure(['data' => ['token']]);
    }

    public function test_turning_it_off_needs_password_and_code(): void
    {
        $admin = User::factory()->superAdmin()->create(['password' => 'Admin@1234']);
        $secret = $this->actingAs($admin)->postJson('/api/v1/auth/2fa/setup')->json('data.secret');
        $this->postJson('/api/v1/auth/2fa/confirm', ['code' => $this->currentCode($secret)])->assertOk();
        $this->travel(31)->seconds();

        $this->postJson('/api/v1/auth/2fa/disable', ['password' => 'wrong', 'code' => $this->currentCode($secret)])->assertStatus(422);
        $this->postJson('/api/v1/auth/2fa/disable', ['password' => 'Admin@1234', 'code' => $this->currentCode($secret)])->assertOk()->assertJsonPath('data.enabled', false);
        $this->assertNull($admin->fresh()->two_factor_secret);
    }
}
