<?php

namespace Tests\Feature;

use App\Models\ContactMessage;
use App\Models\SupportTicket;
use App\Models\User;
use App\Notifications\StudentMessage;
use App\Notifications\SupportTicketReceived;
use App\Services\Security\CaptchaService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class SupportTicketTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, string> */
    private function ticket(array $overrides = []): array
    {
        return ['category' => 'technical', 'subject' => 'Test does not open', 'message' => 'When I press Start test the page stays blank.', ...$overrides];
    }

    public function test_a_student_raises_a_ticket_the_team_replies_and_the_student_writes_back(): void
    {
        Notification::fake();
        $admin = User::factory()->superAdmin()->create();
        $student = User::factory()->create();

        $created = $this->actingAs($student)->postJson('/api/v1/support/tickets', $this->ticket())
            ->assertCreated()
            ->assertJsonPath('data.status', 'open')
            ->assertJsonPath('data.messages.0.fromStaff', false)
            ->json('data');
        Notification::assertSentTo($admin, SupportTicketReceived::class);

        // Admin → Messages → Queries shows it with the student, and answers it.
        $this->actingAs($admin)->getJson('/api/v1/admin/support-tickets')->assertOk()
            ->assertJsonPath('data.counts.open', 1)
            ->assertJsonPath('data.items.0.student.id', (string) $student->id);
        $this->actingAs($admin)->postJson("/api/v1/admin/support-tickets/{$created['id']}/messages", ['body' => 'Please clear the cache and try again.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'answered')
            ->assertJsonPath('data.messages.1.author', 'Support team');
        Notification::assertSentTo($student, StudentMessage::class);

        // The student reads the reply and writes again: back to "open" for the team.
        $this->actingAs($student)->getJson("/api/v1/support/tickets/{$created['id']}")->assertOk()->assertJsonCount(2, 'data.messages');
        $this->actingAs($student)->postJson("/api/v1/support/tickets/{$created['id']}/messages", ['body' => 'Still blank.'])
            ->assertOk()->assertJsonPath('data.status', 'open');

        $this->actingAs($student)->postJson("/api/v1/support/tickets/{$created['id']}/close")->assertOk()->assertJsonPath('data.status', 'closed');
    }

    public function test_a_student_sees_only_their_own_tickets_and_the_form_is_validated(): void
    {
        $owner = User::factory()->create();
        $other = User::factory()->create();
        $ticket = SupportTicket::factory()->for($owner)->create();

        $this->actingAs($other)->getJson('/api/v1/support/tickets')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($other)->getJson("/api/v1/support/tickets/{$ticket->id}")->assertNotFound();
        $this->actingAs($other)->postJson("/api/v1/support/tickets/{$ticket->id}/messages", ['body' => 'hi'])->assertNotFound();

        $this->actingAs($owner)->postJson('/api/v1/support/tickets', $this->ticket(['category' => 'spam', 'subject' => 'Hi', 'message' => 'short']))
            ->assertUnprocessable()->assertJsonValidationErrors(['category', 'subject', 'message']);
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/support/tickets')->assertUnauthorized();
    }

    public function test_only_admins_with_student_access_can_open_queries(): void
    {
        $ticket = SupportTicket::factory()->create();

        $this->actingAs(User::factory()->create())->getJson('/api/v1/admin/support-tickets')->assertForbidden();
        $this->actingAs(User::factory()->superAdmin()->create())->putJson("/api/v1/admin/support-tickets/{$ticket->id}", ['status' => 'closed'])
            ->assertOk()->assertJsonPath('data.status', 'closed');
    }

    public function test_the_contact_form_makes_a_ticket_for_a_logged_in_student_and_an_inquiry_for_a_visitor(): void
    {
        Notification::fake();
        $student = User::factory()->create();
        $form = fn () => (function () {
            $captcha = app(CaptchaService::class)->issue();

            return ['captchaToken' => $captcha['token'], 'captcha' => $captcha['code'], 'name' => 'Asha Verma', 'email' => 'asha@example.com', 'topic' => 'payment', 'message' => 'My package is still pending after paying.'];
        })();

        $this->actingAs($student, 'sanctum')->postJson('/api/v1/public/contact', $form())->assertCreated();
        $this->assertSame(1, SupportTicket::query()->whereBelongsTo($student)->count());
        $this->assertSame(0, ContactMessage::query()->count());

        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/public/contact', $form())->assertCreated();
        $this->assertSame(1, ContactMessage::query()->whereNull('user_id')->count());
    }
}
