<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\Subtopic;
use App\Models\TestAttempt;
use App\Models\User;
use App\Notifications\ParentReportNotification;
use App\Services\Authentication\ReferralService;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Full mock test, exam-pattern and practice papers, bookmarks, parent report, referrals and Hindi-medium questions. */
class ReviewFeaturesTest extends TestCase
{
    use RefreshDatabase;

    private User $student;

    private Subtopic $subtopic;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        $this->student = User::factory()->create();
        $this->subtopic = Subtopic::query()->where('slug', 'projectile-motion')
            ->whereHas('topic.subject', fn ($q) => $q->where('class_id', SchoolClass::query()->where('level', 12)->value('id')))
            ->with('topic')->firstOrFail();
        config(['testing.mock_questions' => 30, 'testing.mock_minutes' => 45]);
    }

    private function base(): array
    {
        return [
            'category' => 'class',
            'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'board_id' => Board::query()->value('id'),
            'subject_id' => $this->subtopic->topic->subject_id,
        ];
    }

    /** An approved Class 12 package for the student. */
    private function givePackage(): void
    {
        Subscription::query()->create([
            'user_id' => $this->student->id, 'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'plan_name' => 'Class 12', 'amount' => 999, 'test_count' => 10, 'status' => Subscription::ACTIVE, 'starts_at' => now()->subMinute(),
        ]);
    }

    public function test_full_mock_test_covers_the_whole_subject(): void
    {
        $attempt = $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->base() + ['mode' => 'mock'])
            ->assertCreated()
            ->assertJsonPath('data.totalQuestions', 30)
            ->assertJsonPath('data.durationMinutes', 45)
            ->assertJsonPath('data.selection.mode', 'mock')
            ->assertJsonPath('data.labels.mode', 'Full mock test')
            ->json('data');

        $this->assertStringEndsWith('Full mock test', $attempt['title']);
        $this->assertArrayNotHasKey('subtopicId', $attempt['selection']);
        // Spread over topics rather than one subtopic.
        $this->assertGreaterThan(1, collect($attempt['questions'])->pluck('topic')->unique()->count());
    }

    public function test_previous_year_papers_are_no_longer_offered(): void
    {
        $this->actingAs($this->student)->getJson('/api/v1/tests/modes?subject_id='.$this->subtopic->topic->subject_id)
            ->assertOk()->assertJsonMissingPath('data.pyq');
        $this->postJson('/api/v1/attempts', $this->base() + ['mode' => 'pyq'])->assertStatus(422)->assertJsonValidationErrors('mode');
        $this->getJson('/api/v1/public/catalog')->assertOk()->assertJsonMissingPath('data.classes.0.pyqCount')->assertJsonMissingPath('data.rules.pyqFromYear');
    }

    public function test_exam_pattern_paper_uses_only_exam_pattern_questions_and_needs_no_package(): void
    {
        $subjectId = $this->subtopic->topic->subject_id;
        $this->actingAs($this->student)->getJson("/api/v1/tests/modes?subject_id={$subjectId}")->assertOk()->assertJsonPath('data.pattern.available', false);

        $ids = Question::query()->where('subject_id', $subjectId)->limit(10)->pluck('id');
        Question::query()->whereIn('id', $ids)->update(['source' => 'mock']);

        $this->getJson("/api/v1/tests/modes?subject_id={$subjectId}")->assertJsonPath('data.pattern.available', true)->assertJsonPath('data.pattern.questions', 10);

        // A free test is enough (unlike practice papers).
        $attempt = $this->postJson('/api/v1/attempts', $this->base() + ['mode' => 'pattern'])
            ->assertCreated()->assertJsonPath('data.totalQuestions', 10)->assertJsonPath('data.labels.mode', 'Exam-pattern paper')->json('data');
        $this->assertEqualsCanonicalizing($ids->map(fn ($id) => (string) $id)->all(), collect($attempt['questions'])->pluck('id')->all());
        $this->assertStringEndsWith('Exam-pattern paper', $attempt['title']);
    }

    public function test_practice_papers_are_fixed_per_set_and_need_a_package(): void
    {
        $subjectId = $this->subtopic->topic->subject_id;
        $this->actingAs($this->student)->getJson("/api/v1/tests/modes?subject_id={$subjectId}")
            ->assertOk()->assertJsonPath('data.papers.available', true)->assertJsonPath('data.papers.sets', 10);

        $this->postJson('/api/v1/attempts', $this->base() + ['mode' => 'paper'])->assertStatus(422)->assertJsonValidationErrors('set');
        $this->postJson('/api/v1/attempts', $this->base() + ['mode' => 'paper', 'set' => 3])->assertStatus(402)->assertJsonPath('code', 'papers_require_subscription');
        $this->givePackage();

        $first = $this->postJson('/api/v1/attempts', $this->base() + ['mode' => 'paper', 'set' => 3])
            ->assertCreated()->assertJsonPath('data.labels.mode', 'Practice paper · Set 3')->assertJsonPath('data.selection.set', '3')->json('data');
        $this->postJson("/api/v1/attempts/{$first['id']}/submit")->assertOk();

        // The same set gives the same paper again; another set gives a different one.
        $again = $this->postJson('/api/v1/attempts', $this->base() + ['mode' => 'paper', 'set' => 3])->assertCreated()->json('data');
        $this->assertEqualsCanonicalizing(collect($first['questions'])->pluck('id')->all(), collect($again['questions'])->pluck('id')->all());
        $this->postJson("/api/v1/attempts/{$again['id']}/submit")->assertOk();

        $other = $this->postJson('/api/v1/attempts', $this->base() + ['mode' => 'paper', 'set' => 4])->assertCreated()->json('data');
        $this->assertNotEqualsCanonicalizing(collect($first['questions'])->pluck('id')->all(), collect($other['questions'])->pluck('id')->all());
    }

    public function test_bookmarks_hide_the_answer_until_the_test_is_submitted(): void
    {
        $sel = $this->base() + ['topic_id' => $this->subtopic->topic_id, 'subtopic_id' => $this->subtopic->id];
        $attempt = $this->actingAs($this->student)->postJson('/api/v1/attempts', $sel)->assertCreated()->json('data');
        $qid = $attempt['questions'][0]['id'];

        $this->postJson("/api/v1/bookmarks/{$qid}", ['note' => 'revise'])->assertCreated();
        $this->getJson('/api/v1/bookmarks/ids')->assertJsonPath('data', [$qid]);
        $this->getJson('/api/v1/bookmarks')->assertJsonPath('data.items.0.revealed', false)->assertJsonPath('data.items.0.correctOption', null);

        $this->postJson("/api/v1/attempts/{$attempt['id']}/submit")->assertOk();
        $item = $this->getJson('/api/v1/bookmarks')->assertOk()->json('data.items.0');
        $this->assertTrue($item['revealed']);
        $this->assertNotNull($item['correctOption']);
        $this->assertSame('revise', $item['note']);

        // Only questions the student was given can be saved.
        $other = Question::query()->whereNotIn('id', TestAttempt::query()->firstOrFail()->answers()->pluck('question_id'))->value('id');
        $this->postJson("/api/v1/bookmarks/{$other}")->assertNotFound();

        $this->deleteJson("/api/v1/bookmarks/{$qid}")->assertOk();
        $this->getJson('/api/v1/bookmarks/ids')->assertJsonPath('data', []);
    }

    public function test_parent_gets_a_report_email_and_a_private_link(): void
    {
        Notification::fake();
        $this->actingAs($this->student)->putJson('/api/v1/parent-report', ['parentEmail' => $this->student->email, 'weekly' => true])->assertStatus(422);
        $link = $this->putJson('/api/v1/parent-report', ['parentName' => 'Mrs Sharma', 'parentEmail' => 'Parent@Example.com', 'weekly' => true])
            ->assertOk()->assertJsonPath('data.parentEmail', 'parent@example.com')->assertJsonPath('data.weekly', true)->json('data.link');

        $this->postJson('/api/v1/parent-report/send')->assertOk();
        Notification::assertSentOnDemand(ParentReportNotification::class, fn ($n, $channels, $notifiable) => $notifiable->routes['mail'] === 'parent@example.com');

        $token = basename($link);
        $this->getJson("/api/v1/public/parent-report/{$token}")->assertOk()
            ->assertJsonPath('data.student.firstName', strtok($this->student->name, ' '))
            ->assertJsonMissingPath('data.student.email');

        $this->postJson('/api/v1/parent-report/link')->assertOk();
        $this->getJson("/api/v1/public/parent-report/{$token}")->assertNotFound();

        $this->artisan('report:parents')->expectsOutputToContain('Parent report sent for 1 students')->assertSuccessful();
    }

    public function test_referral_gives_both_students_extra_free_tests_after_verification(): void
    {
        $code = $this->actingAs($this->student)->getJson('/api/v1/referrals')->assertOk()->json('data.code');
        $this->assertSame(5, $this->getJson('/api/v1/subscription')->json('data.freeTestLimit'));

        $friend = User::factory()->unverified()->create(['referred_by' => User::query()->where('referral_code', $code)->value('id')]);
        app(ReferralService::class)->reward($friend);
        app(ReferralService::class)->reward($friend->fresh()); // only once

        $this->assertSame(2, $friend->fresh()->bonus_free_tests);
        $this->actingAs($this->student->fresh())->getJson('/api/v1/subscription')->assertJsonPath('data.freeTestLimit', 7)->assertJsonPath('data.freeRemaining', 7);
        $this->getJson('/api/v1/referrals')->assertJsonPath('data.joined', 1)->assertJsonPath('data.rewarded', 1)->assertJsonPath('data.bonusTests', 2);
    }

    public function test_hindi_text_is_saved_and_served_in_the_test(): void
    {
        $admin = User::factory()->superAdmin()->create();
        $q = Question::query()->where('subtopic_id', $this->subtopic->id)->with('options')->firstOrFail();
        $payload = [
            'category' => 'class', 'classId' => $q->class_id, 'subjectId' => $q->subject_id, 'topicId' => $q->topic_id, 'subtopicId' => $q->subtopic_id,
            'difficulty' => $q->difficulty, 'text' => $q->text, 'options' => $q->options->pluck('text', 'label')->all(), 'correctOption' => $q->correctLabel(),
            'explanation' => $q->explanation ?: 'Because.', 'marks' => 4, 'status' => 'active',
            'textHi' => 'प्रक्षेप्य का परास क्या है?', 'optionsHi' => ['A' => 'क', 'B' => 'ख', 'C' => 'ग', 'D' => 'घ'], 'explanationHi' => 'क्योंकि।',
        ];
        $this->actingAs($admin)->putJson("/api/v1/admin/questions/{$q->id}", $payload)->assertOk()->assertJsonPath('data.textHi', 'प्रक्षेप्य का परास क्या है?');

        $attempt = $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->base() + ['topic_id' => $this->subtopic->topic_id, 'subtopic_id' => $this->subtopic->id])->json('data');
        $served = collect($attempt['questions'])->firstWhere('id', (string) $q->id);
        $this->assertNotNull($served);
        $this->assertSame('प्रक्षेप्य का परास क्या है?', $served['textHi']);
        $this->assertContains('क', collect($served['options'])->pluck('textHi')->all());
    }
}
