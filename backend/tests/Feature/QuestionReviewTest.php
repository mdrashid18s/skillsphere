<?php

namespace Tests\Feature;

use App\Models\Question;
use App\Models\Subtopic;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Nothing written in the admin panel goes live until a reviewer publishes it; "not publish" needs a reason. */
class QuestionReviewTest extends TestCase
{
    use RefreshDatabase;

    private User $writer;

    private User $reviewer;

    private Subtopic $subtopic;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        $this->writer = User::factory()->contentManager()->create(['name' => 'Asha Writer']);
        $this->reviewer = User::factory()->reviewer()->create(['name' => 'Ravi Reviewer']);
        $this->subtopic = Subtopic::query()->with('topic.subject')->whereHas('topic.subject', fn ($q) => $q->whereNotNull('class_id'))->firstOrFail();
    }

    /** @return array<string, mixed> */
    private function payload(array $override = []): array
    {
        return $override + [
            'category' => 'class', 'classId' => $this->subtopic->topic->subject->class_id, 'subjectId' => $this->subtopic->topic->subject_id, 'topicId' => $this->subtopic->topic_id,
            'difficulty' => 'easy', 'text' => 'What is the value of 2 + 2 in base ten?', 'options' => ['A' => '3', 'B' => '4', 'C' => '5', 'D' => '6'],
            'correctOption' => 'B', 'explanation' => '2 + 2 = 4', 'marks' => 4, 'status' => 'review',
        ];
    }

    private function write(array $override = []): Question
    {
        $id = $this->actingAs($this->writer)->postJson('/api/v1/admin/questions', $this->payload($override))->assertCreated()->json('data.id');

        return Question::query()->findOrFail($id);
    }

    public function test_a_question_goes_live_only_when_a_reviewer_publishes_it(): void
    {
        $this->actingAs($this->writer)->postJson('/api/v1/admin/questions', $this->payload(['status' => 'active']))->assertStatus(422)->assertJsonValidationErrors('status');
        $q = $this->write();
        $this->assertSame('review', $q->status);
        $this->assertTrue($q->needs_review);

        // The writer cannot switch it on; the reviewer sees it waiting and publishes it.
        $this->putJson("/api/v1/admin/questions/{$q->id}/status", ['status' => 'active'])->assertStatus(422)->assertJsonPath('code', 'needs_review');
        $this->postJson("/api/v1/admin/review/questions/{$q->id}/publish")->assertForbidden();

        $this->actingAs($this->reviewer)->getJson('/api/v1/admin/review/questions?state=pending')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.review.author', 'Asha Writer')->assertJsonPath('data.0.correctOption', 'B');
        $this->postJson("/api/v1/admin/review/questions/{$q->id}/publish")->assertOk()
            ->assertJsonPath('data.status', 'active')->assertJsonPath('data.review.reviewedBy', 'Ravi Reviewer');
        $this->assertFalse($q->fresh()->needs_review);
        $this->postJson("/api/v1/admin/review/questions/{$q->id}/publish")->assertStatus(409);
        $this->getJson('/api/v1/admin/review/summary')->assertOk()->assertJsonPath('data.pending', 0)->assertJsonPath('data.publishedToday', 1);

        // A published question can be taken off and switched back on without a new review…
        $this->actingAs($this->writer)->putJson("/api/v1/admin/questions/{$q->id}/status", ['status' => 'retired'])->assertOk();
        $this->putJson("/api/v1/admin/questions/{$q->id}/status", ['status' => 'active'])->assertOk()->assertJsonPath('data.status', 'active');

        // …but once it is edited it is out of tests again until a reviewer publishes the new version.
        $this->putJson("/api/v1/admin/questions/{$q->id}", $this->payload(['text' => 'What is the value of 2 + 2 in base 10?']))->assertOk()->assertJsonPath('data.status', 'review');
        $this->putJson("/api/v1/admin/questions/{$q->id}/status", ['status' => 'active'])->assertStatus(422);
    }

    public function test_not_publishing_needs_a_reason_that_the_writer_sees(): void
    {
        $q = $this->write();
        $this->actingAs($this->reviewer)->postJson("/api/v1/admin/review/questions/{$q->id}/reject", ['reason' => ''])->assertStatus(422)->assertJsonValidationErrors('reason');
        $this->postJson("/api/v1/admin/review/questions/{$q->id}/reject", ['reason' => 'bad'])->assertStatus(422)->assertJsonValidationErrors('reason');
        $this->postJson("/api/v1/admin/review/questions/{$q->id}/reject", ['reason' => 'Option B and C are both correct; fix the options.'])->assertOk()
            ->assertJsonPath('data.status', 'rejected')->assertJsonPath('data.review.note', 'Option B and C are both correct; fix the options.');
        $this->getJson('/api/v1/admin/review/questions?state=rejected')->assertJsonPath('meta.total', 1);

        // The writer sees why; saving the fix as a draft keeps the reason, sending it for review clears it.
        $this->actingAs($this->writer)->getJson("/api/v1/admin/questions?id={$q->id}")->assertJsonPath('data.0.review.note', 'Option B and C are both correct; fix the options.');
        $this->putJson("/api/v1/admin/questions/{$q->id}", $this->payload(['status' => 'draft']))->assertJsonPath('data.status', 'draft')->assertJsonPath('data.review.note', 'Option B and C are both correct; fix the options.');
        $this->putJson("/api/v1/admin/questions/{$q->id}", $this->payload())->assertJsonPath('data.status', 'review')->assertJsonPath('data.review.note', null);
        $this->assertSame('review', $q->fresh()->status);
    }

    public function test_the_reviewer_dashboard_counts_what_came_in_and_what_was_decided(): void
    {
        $published = $this->write();
        $rejected = $this->write(['text' => 'Which of these numbers is the largest one?']);
        $this->write(['text' => 'Which of these numbers is the smallest one?']);
        $this->write(['text' => 'A draft that is not sent for review yet.', 'status' => 'draft']);

        $this->actingAs($this->reviewer)->postJson("/api/v1/admin/review/questions/{$published->id}/publish")->assertOk();
        $this->postJson("/api/v1/admin/review/questions/{$rejected->id}/reject", ['reason' => 'Two options are the same; fix option D.'])->assertOk();

        // The writer fixes the rejected one and sends it again: it waits again, but the decision stays counted.
        $this->actingAs($this->writer)->putJson("/api/v1/admin/questions/{$rejected->id}", $this->payload(['text' => 'Which of these numbers is the largest?']))->assertOk();
        // It came back to its own reviewer; the super admin may decide any waiting question.
        $other = User::factory()->superAdmin()->create();
        $this->actingAs($other)->postJson("/api/v1/admin/review/questions/{$rejected->id}/reject", ['reason' => 'Still two options are the same.'])->assertOk();

        $data = $this->actingAs($this->reviewer)->getJson('/api/v1/admin/review/dashboard')->assertOk()->json('data');
        $this->assertSame(1, $data['totals']['pending']);
        $this->assertSame(1, $data['totals']['rejected']);
        $this->assertSame(3, $data['totals']['sentToday']);
        $this->assertSame(['published' => 1, 'rejected' => 2], $data['decisions']['today']);
        $this->assertSame(['published' => 1, 'rejected' => 1], $data['mine']['all']);
        // The chart starts with the last 30 days, up to today.
        $this->assertCount(30, $data['daily']);
        $this->assertSame(today()->toDateString(), end($data['daily'])['date']);
        $this->assertSame(['sent' => 3, 'published' => 1, 'rejected' => 2], array_intersect_key(end($data['daily']), ['sent' => 0, 'published' => 0, 'rejected' => 0]));
        $this->assertSame(today()->year, $data['firstYear']);
        $this->assertSame(1, $data['waitingBySubject'][0]['count']);
        $this->assertSame('Still two options are the same.', $data['problems'][0]['reason']);
        $this->assertSame('Asha Writer', $data['problems'][0]['author']);

        $this->actingAs($this->writer)->getJson('/api/v1/admin/review/dashboard')->assertForbidden();
    }

    public function test_waiting_questions_are_shared_out_one_reviewer_each(): void
    {
        // One reviewer: every question goes to them.
        $first = $this->write();
        $this->assertSame($this->reviewer->id, $first->assigned_to);

        // Two reviewers: the newer questions go to whoever has fewer waiting, the lower id when even.
        $second = User::factory()->reviewer()->create(['name' => 'Neha Reviewer']);
        $questions = collect(['Which number is the largest of all?', 'Which number is the smallest of all?', 'Which number is even here?'])
            ->map(fn (string $text) => $this->write(['text' => $text]));
        $this->assertSame([$second->id, $this->reviewer->id, $second->id], $questions->pluck('assigned_to')->all());

        // Each reviewer sees and decides only their own share; the dashboard counts only it too.
        $this->actingAs($this->reviewer)->getJson('/api/v1/admin/review/questions?state=pending')->assertOk()
            ->assertJsonPath('meta.total', 2)->assertJsonPath('data.0.review.assignedTo', 'Ravi Reviewer');
        $this->getJson('/api/v1/admin/review/summary')->assertJsonPath('data.pending', 2);
        $this->getJson('/api/v1/admin/review/dashboard')->assertJsonPath('data.totals.pending', 2)->assertJsonPath('data.totals.inReview', 4);
        $this->postJson("/api/v1/admin/review/questions/{$questions[0]->id}/publish")->assertForbidden()->assertJsonPath('code', 'assigned_elsewhere');
        $this->getJson("/api/v1/admin/review/questions/{$questions[0]->id}")->assertForbidden();
        $this->actingAs($second)->postJson("/api/v1/admin/review/questions/{$questions[0]->id}/publish")->assertOk();

        // The super admin sees every waiting question and who has it.
        $admin = User::factory()->superAdmin()->create();
        $this->actingAs($admin)->getJson('/api/v1/admin/review/questions?state=pending')->assertJsonPath('meta.total', 3);

        // A reviewer who is suspended: their waiting questions go to the other one.
        $second->forceFill(['status' => 'suspended'])->save();
        $this->actingAs($this->reviewer)->getJson('/api/v1/admin/review/questions?state=pending')->assertJsonPath('meta.total', 3);
        $this->assertSame($this->reviewer->id, $questions[2]->fresh()->assigned_to);

        // Waiting questions with no reviewer yet (from before sharing out) are shared out on opening the desk.
        $second->forceFill(['status' => 'active'])->save();
        Question::query()->where('status', Question::STATUS_REVIEW)->update(['assigned_to' => null]);
        $this->getJson('/api/v1/admin/review/questions?state=pending')->assertJsonPath('meta.total', 2);
        $this->actingAs($second)->getJson('/api/v1/admin/review/questions?state=pending')->assertJsonPath('meta.total', 1);
    }

    public function test_the_reviewer_dashboard_chart_shows_any_range(): void
    {
        $this->write();
        $this->write(['text' => 'Which of these numbers is the largest one?']);
        $today = today()->toDateString();

        $this->actingAs($this->reviewer);
        $week = $this->getJson('/api/v1/admin/review/daily?from='.today()->subDays(6)->toDateString().'&to='.$today)->assertOk()->json('data.daily');
        $this->assertCount(7, $week);
        $this->assertSame(['date' => $today, 'sent' => 2, 'published' => 0, 'rejected' => 0], end($week));

        // A past month: every day of it, nothing counted.
        $leap = $this->getJson('/api/v1/admin/review/daily?from=2024-02-01&to=2024-02-29')->assertOk()->json('data.daily');
        $this->assertCount(29, $leap);
        $this->assertSame(['date' => '2024-02-29', 'sent' => 0, 'published' => 0, 'rejected' => 0], end($leap));

        // All time: month by month, any length.
        $months = $this->getJson('/api/v1/admin/review/daily?from=2024-01-01&to='.$today.'&by=month')->assertOk()->json('data.daily');
        $this->assertSame('2024-01-01', $months[0]['date']);
        $this->assertSame(['date' => today()->format('Y-m-01'), 'sent' => 2, 'published' => 0, 'rejected' => 0], end($months));

        $this->getJson('/api/v1/admin/review/daily?from='.$today.'&to='.today()->addDay()->toDateString())->assertUnprocessable();
        $this->getJson('/api/v1/admin/review/daily?from=2024-03-01&to=2024-02-01')->assertUnprocessable();
        $this->getJson('/api/v1/admin/review/daily?from=2024-01-01&to=2024-06-30')->assertUnprocessable()->assertJsonValidationErrors('from');
        $this->actingAs($this->writer)->getJson('/api/v1/admin/review/daily?from=2024-02-01&to=2024-02-29')->assertForbidden();
    }

    public function test_a_reviewer_updates_their_own_name_and_mobile(): void
    {
        $this->actingAs($this->reviewer)->patchJson('/api/v1/profile', ['name' => 'Ravi 2', 'mobile' => '12345'])
            ->assertStatus(422)->assertJsonValidationErrors(['name', 'mobile']);
        $this->patchJson('/api/v1/profile', ['name' => '  Ravi   Kumar ', 'mobile' => '+91 98765 11111'])->assertOk()
            ->assertJsonPath('data.user.name', 'Ravi Kumar')->assertJsonPath('data.user.mobile', '9876511111')->assertJsonPath('data.user.role', 'reviewer');
        $this->assertNull($this->reviewer->fresh()->profile);
    }

    public function test_a_reviewer_can_only_read_and_review(): void
    {
        $q = $this->write();
        $this->actingAs($this->reviewer);
        $this->getJson('/api/v1/admin/questions')->assertForbidden();
        $this->putJson("/api/v1/admin/questions/{$q->id}", $this->payload())->assertForbidden();
        $this->deleteJson("/api/v1/admin/questions/{$q->id}")->assertForbidden();
        $this->getJson('/api/v1/admin/students')->assertForbidden();
        $this->getJson('/api/v1/admin/staff')->assertForbidden();
    }

    public function test_the_super_admin_adds_reviewers_who_can_then_sign_in(): void
    {
        $admin = User::factory()->superAdmin()->create();
        $this->actingAs($admin)->postJson('/api/v1/admin/staff', ['name' => 'Neha 2', 'email' => 'bad', 'mobile' => '12345', 'role' => 'student', 'password' => 'short'])
            ->assertStatus(422)->assertJsonValidationErrors(['name', 'email', 'mobile', 'role', 'password']);

        $member = $this->postJson('/api/v1/admin/staff', [
            'name' => '  Neha   Verma ', 'email' => ' Neha.Reviewer@Example.com ', 'mobile' => '+91 98765 43210', 'role' => 'reviewer', 'password' => 'Review@123',
        ])->assertCreated()->assertJsonPath('data.role', 'reviewer')->assertJsonPath('data.email', 'neha.reviewer@example.com')->assertJsonPath('data.mobile', '9876543210')->json('data');
        $this->getJson('/api/v1/admin/staff')->assertOk()->assertJsonFragment(['email' => 'neha.reviewer@example.com']);

        $this->postJson('/api/v1/auth/signin', ['email' => 'neha.reviewer@example.com', 'password' => 'Review@123'])->assertOk()->assertJsonPath('data.user.role', 'reviewer');

        $this->actingAs($admin)->putJson("/api/v1/admin/staff/{$member['id']}", ['status' => 'suspended'])->assertOk()->assertJsonPath('data.status', 'suspended');
        $this->postJson('/api/v1/auth/signin', ['email' => 'neha.reviewer@example.com', 'password' => 'Review@123'])->assertForbidden();
        $this->putJson("/api/v1/admin/staff/{$admin->id}", ['status' => 'suspended'])->assertForbidden();
        $this->actingAs($this->writer)->postJson('/api/v1/admin/staff', [])->assertForbidden();
    }
}
