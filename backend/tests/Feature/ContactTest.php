<?php

namespace Tests\Feature;

use App\Models\ContactMessage;
use App\Models\User;
use App\Notifications\ContactMessageReceived;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class ContactTest extends TestCase
{
    use RefreshDatabase;

    private function form(array $overrides = []): array
    {
        return [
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
        $this->postJson('/api/v1/public/contact', $this->form(['website' => 'http://spam.test']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['website']);

        $this->assertDatabaseCount('contact_messages', 0);
    }

    public function test_super_admin_sets_contact_details_shown_on_the_public_page(): void
    {
        $this->getJson('/api/v1/public/contact')->assertOk()->assertJsonPath('data.email', null);

        $this->actingAs(User::factory()->superAdmin()->create())
            ->putJson('/api/v1/admin/contact-details', ['email' => 'help@skillsphere.test', 'whatsapp' => '+91 90000 00000', 'hours' => ''])
            ->assertOk();

        $this->getJson('/api/v1/public/contact')->assertOk()
            ->assertJsonPath('data.email', 'help@skillsphere.test')
            ->assertJsonPath('data.whatsapp', '+91 90000 00000')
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
