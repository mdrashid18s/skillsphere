<?php

namespace Tests\Feature;

use App\Models\ContactMessage;
use App\Models\User;
use App\Notifications\ContactMessageReceived;
use App\Services\Security\CaptchaService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class ContactTest extends TestCase
{
    use RefreshDatabase;

    private function form(array $overrides = []): array
    {
        $captcha = app(CaptchaService::class)->issue();

        return [
            'captchaToken' => $captcha['token'],
            'captcha' => $captcha['code'],
            'name' => 'Asha Verma',
            'email' => 'asha@example.com',
            'phone' => '+91 98765 43210',
            'topic' => 'payment',
            'message' => 'My package is still pending after paying the admin.',
            ...$overrides,
        ];
    }

    public function test_a_guest_can_send_a_message_and_super_admins_are_emailed(): void
    {
        Notification::fake();
        $admin = User::factory()->superAdmin()->create();
        $student = User::factory()->create();

        $this->postJson('/api/v1/public/contact', $this->form())->assertCreated();

        $saved = ContactMessage::query()->sole();
        $this->assertSame('payment', $saved->topic);
        $this->assertSame('9876543210', $saved->phone);
        $this->assertSame('new', $saved->status);
        $this->assertNull($saved->user_id);
        Notification::assertSentTo($admin, ContactMessageReceived::class);
        Notification::assertNotSentTo($student, ContactMessageReceived::class);
    }

    public function test_the_form_is_validated_and_bots_filling_the_honeypot_are_rejected(): void
    {
        Notification::fake();

        $this->postJson('/api/v1/public/contact', $this->form(['email' => 'nope', 'message' => 'short', 'topic' => 'spam']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'message', 'topic']);
        // Site-wide people rules: letters-only name, 10-digit Indian mobile, proper email.
        $this->postJson('/api/v1/public/contact', $this->form(['name' => 'Asha 123', 'phone' => '12345', 'email' => 'asha@example']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'phone', 'email']);
        $this->postJson('/api/v1/public/contact', $this->form(['phone' => '5876543210']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['phone']);
        $this->postJson('/api/v1/public/contact', $this->form(['website' => 'http://spam.test']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['website']);

        $this->assertDatabaseCount('contact_messages', 0);
    }

    public function test_the_message_needs_the_right_security_code_and_each_code_works_once(): void
    {
        Notification::fake();

        $response = $this->getJson('/api/v1/public/captcha')->assertOk();
        $this->assertStringStartsWith('data:image/svg+xml;base64,', $response->json('data.image'));
        $this->assertNull($response->json('data.code'));

        $this->postJson('/api/v1/public/contact', $this->form(['captcha' => null]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['captcha']);
        $this->postJson('/api/v1/public/contact', $this->form(['captcha' => 'WRONG']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['captcha']);

        // Codes mix capitals, small letters and numbers, and the case must match.
        $issued = app(CaptchaService::class)->issue();
        $this->assertMatchesRegularExpression('/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)[A-Za-z\d]{5}$/', $issued['code']);
        $this->postJson('/api/v1/public/contact', [...$this->form(), 'captchaToken' => $issued['token'], 'captcha' => strtoupper($issued['code'])])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['captcha']);

        $form = $this->form();
        $this->postJson('/api/v1/public/contact', $form)->assertCreated();
        $this->postJson('/api/v1/public/contact', $form)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['captcha']);

        $this->assertDatabaseCount('contact_messages', 1);
    }

    public function test_super_admin_sets_contact_details_shown_on_the_public_page(): void
    {
        $this->getJson('/api/v1/public/contact')->assertOk()->assertJsonPath('data.email', null);

        $this->actingAs(User::factory()->superAdmin()->create())
            ->putJson('/api/v1/admin/contact-details', ['email' => 'help@skillsphere.test', 'whatsapp' => '+91 90000 00000', 'hours' => ''])
            ->assertOk();

        $this->getJson('/api/v1/public/contact')->assertOk()
            ->assertJsonPath('data.email', 'help@skillsphere.test')
            ->assertJsonPath('data.whatsapp', '9000000000')
            ->assertJsonPath('data.hours', null);
    }

    public function test_super_admin_lists_and_updates_messages_but_students_cannot(): void
    {
        $message = ContactMessage::factory()->create();
        ContactMessage::factory()->create(['status' => 'closed']);

        $this->actingAs(User::factory()->create())->getJson('/api/v1/admin/contact-messages')->assertForbidden();

        $this->actingAs(User::factory()->superAdmin()->create());
        $this->getJson('/api/v1/admin/contact-messages')->assertOk()->assertJsonCount(1, 'data.items')->assertJsonPath('data.counts.new', 1);

        $this->putJson("/api/v1/admin/contact-messages/{$message->id}", ['status' => 'replied'])->assertOk()->assertJsonPath('data.status', 'replied');
        $this->assertNotNull($message->fresh()->replied_at);
    }
}
