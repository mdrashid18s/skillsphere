<?php

namespace Tests\Feature;

use App\Models\EmailVerification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * The Classes and the Entrance sites (sub-domains) use the same accounts: a sign-up remembers which
 * site it was made on, and a signed-in user moves to a site with a one-time code instead of a password.
 */
class SectionSitesTest extends TestCase
{
    use RefreshDatabase;

    private const CLASSES = ['Origin' => 'http://class.skillsphere.test:3000'];

    private const ENTRANCE = ['Origin' => 'http://entrance.skillsphere.test:3000'];

    public function test_a_sign_up_on_a_section_site_starts_on_that_kind_of_course(): void
    {
        Notification::fake();
        $this->postJson('/api/v1/auth/signup', [
            'name' => 'Riya Sen', 'mobile' => '9876543210', 'email' => 'riya@example.com', 'password' => 'secret123', 'password_confirmation' => 'secret123',
        ], self::ENTRANCE)->assertCreated();
        EmailVerification::query()->latest('id')->first()->update(['code_hash' => Hash::make('424242')]);

        $this->postJson('/api/v1/auth/email/verify', ['email' => 'riya@example.com', 'code' => '424242'], self::ENTRANCE)->assertOk()
            ->assertJsonPath('data.profile.activeTrack', 'exam');
    }

    public function test_a_sign_up_on_the_main_site_is_unchanged(): void
    {
        Notification::fake();
        $this->postJson('/api/v1/auth/signup', [
            'name' => 'Riya Sen', 'mobile' => '9876543210', 'email' => 'riya@example.com', 'password' => 'secret123', 'password_confirmation' => 'secret123',
        ], ['Origin' => 'http://localhost:3000'])->assertCreated();
        EmailVerification::query()->latest('id')->first()->update(['code_hash' => Hash::make('424242')]);

        $this->postJson('/api/v1/auth/email/verify', ['email' => 'riya@example.com', 'code' => '424242'])->assertOk()
            ->assertJsonPath('data.profile.activeTrack', null);
    }

    public function test_a_one_time_code_signs_the_user_in_on_the_site_it_was_made_for(): void
    {
        $student = User::factory()->create();
        $this->postJson('/api/v1/auth/handoff', ['section' => 'class'])->assertUnauthorized();
        $this->postJson('/api/v1/auth/handoff/redeem', ['code' => str_repeat('a', 64)], self::CLASSES)->assertUnauthorized()->assertJsonPath('code', 'handoff_invalid');

        $this->actingAs($student)->postJson('/api/v1/auth/handoff', ['section' => 'other'])->assertUnprocessable();
        $code = $this->postJson('/api/v1/auth/handoff', ['section' => 'class'])->assertOk()->json('data.code');
        $this->assertSame(64, strlen($code));
        $this->app['auth']->forgetGuards();

        // Only on the site it was made for…
        $other = $this->actingAs($student)->postJson('/api/v1/auth/handoff', ['section' => 'class'])->json('data.code');
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/auth/handoff/redeem', ['code' => $other], self::ENTRANCE)->assertUnauthorized();

        // …and only once.
        $token = $this->postJson('/api/v1/auth/handoff/redeem', ['code' => $code], self::CLASSES)->assertOk()
            ->assertJsonPath('data.user.email', $student->email)->json('data.token');
        $this->assertNotEmpty($token);
        $this->postJson('/api/v1/auth/handoff/redeem', ['code' => $code], self::CLASSES)->assertUnauthorized();
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.user.email', $student->email);
    }

    public function test_a_suspended_account_cannot_use_a_code(): void
    {
        $student = User::factory()->create();
        $code = $this->actingAs($student)->postJson('/api/v1/auth/handoff', ['section' => 'entrance'])->json('data.code');
        $student->forceFill(['status' => 'suspended'])->save();
        $this->app['auth']->forgetGuards();

        $this->postJson('/api/v1/auth/handoff/redeem', ['code' => $code], self::ENTRANCE)->assertForbidden();
    }

    public function test_moving_between_the_sites_often_is_not_refused_and_leaves_sign_in_its_own_limit(): void
    {
        $student = User::factory()->create();
        for ($i = 0; $i < 12; $i++) {
            $this->actingAs($student)->postJson('/api/v1/auth/handoff', ['section' => 'class'])->assertOk();
        }
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/auth/signin', ['email' => $student->email, 'password' => 'wrong-password'])->assertHeader('X-RateLimit-Remaining', 9);
    }
}
