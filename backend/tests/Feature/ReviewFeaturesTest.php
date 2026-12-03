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
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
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

    public function test_practice_test_covers_the_whole_subject_with_the_admin_length(): void
    {
        config(['testing.practice_questions' => 10, 'testing.practice_minutes' => 20]);
        $subjectId = $this->subtopic->topic->subject_id;

        // Picked subtopics from an old link are ignored: a practice test is always the whole subject.
        $attempt = $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->base() + ['mode' => 'practice', 'subtopic_ids' => [$this->subtopic->id]])
            ->assertCreated()
            ->assertJsonPath('data.totalQuestions', 10)
            ->assertJsonPath('data.durationMinutes', 20)
            ->assertJsonPath('data.selection.mode', 'practice')
            ->assertJsonPath('data.labels.mode', 'Practice test')
            ->assertJsonPath('data.labels.topic', 'Full subject')
            ->json('data');

        $this->assertStringEndsWith('Practice test · Full subject', $attempt['title']);
        $this->assertArrayNotHasKey('subtopicIds', $attempt['selection']);
        // Questions come from more than one topic of the subject, and only from this subject.
        $picked = Question::query()->whereIn('id', collect($attempt['questions'])->pluck('id'))->get(['topic_id', 'subject_id']);
        $this->assertGreaterThan(1, $picked->pluck('topic_id')->unique()->count());
        $this->assertSame([$subjectId], $picked->pluck('subject_id')->unique()->values()->all());
    }

    public function test_topic_test_always_covers_the_whole_topic(): void
    {
        // A subtopic from an old link is ignored.
        $attempt = $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->base() + ['mode' => 'topic', 'topic_id' => $this->subtopic->topic_id, 'subtopic_id' => $this->subtopic->id])
            ->assertCreated()
            ->assertJsonPath('data.labels.mode', 'Topic test')
            ->assertJsonPath('data.labels.topic', $this->subtopic->topic->name)
            ->assertJsonPath('data.selection.topicId', (string) $this->subtopic->topic_id)
            ->json('data');

        $this->assertArrayNotHasKey('subtopic', $attempt['labels']);
        $this->assertArrayNotHasKey('subtopicId', $attempt['selection']);
        $this->assertStringEndsWith($this->subtopic->topic->name, $attempt['title']);
        $this->assertStringNotContainsString('subtopic', strtolower($attempt['title']));
    }

    public function test_only_topic_and_practice_tests_can_be_started(): void
    {
        foreach (['mock', 'pattern', 'paper'] as $mode) {
            $this->actingAs($this->student)->postJson('/api/v1/attempts', $this->base() + ['mode' => $mode])->assertStatus(422)->assertJsonValidationErrors('mode');
        }
        $this->getJson('/api/v1/tests/modes?subject_id='.$this->subtopic->topic->subject_id)->assertOk()
            ->assertJsonPath('data.practice.available', true)
            ->assertJsonMissingPath('data.mock')
            ->assertJsonMissingPath('data.papers');
    }

    public function test_previous_year_papers_are_no_longer_offered(): void
    {
        $this->actingAs($this->student)->getJson('/api/v1/tests/modes?subject_id='.$this->subtopic->topic->subject_id)
            ->assertOk()->assertJsonMissingPath('data.pyq');
        $this->postJson('/api/v1/attempts', $this->base() + ['mode' => 'pyq'])->assertStatus(422)->assertJsonValidationErrors('mode');
        $this->getJson('/api/v1/public/catalog')->assertOk()->assertJsonMissingPath('data.classes.0.pyqCount')->assertJsonMissingPath('data.rules.pyqFromYear');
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

    public function test_student_adds_their_parents_whatsapp_number_in_the_profile(): void
    {
        $this->actingAs($this->student)->patchJson('/api/v1/profile', ['parentMobile' => $this->student->mobile])->assertStatus(422)->assertJsonValidationErrorFor('parentMobile');
        $this->patchJson('/api/v1/profile', ['parentMobile' => '12345'])->assertStatus(422);

        $this->patchJson('/api/v1/profile', ['parentName' => 'Sunita  Sharma', 'parentMobile' => '+91 98765-43210'])->assertOk()
            ->assertJsonPath('data.profile.parentName', 'Sunita Sharma')
            ->assertJsonPath('data.profile.parentMobile', '9876543210');

        // Students have no parent report pages or links any more.
        $this->getJson('/api/v1/parent-report')->assertNotFound();
        $this->getJson('/api/v1/admin/students/'.$this->student->id.'/parent-report')->assertForbidden();
    }

    public function test_admin_sees_the_parent_and_a_report_for_each_of_their_children(): void
    {
        $this->student->profile()->updateOrCreate([], ['parent_name' => 'Sunita Sharma', 'parent_mobile' => '9876543210']);
        $sibling = User::factory()->create(['name' => 'Aanya Sharma']);
        $sibling->profile()->updateOrCreate([], ['parent_mobile' => '9876543210']);
        User::factory()->create()->profile()->updateOrCreate([], ['parent_mobile' => '9000000000']);
        $admin = User::factory()->superAdmin()->create();

        $this->actingAs($admin)->getJson("/api/v1/admin/students/{$this->student->id}/parent-report")->assertOk()
            ->assertJsonPath('data.parent.name', 'Sunita Sharma')
            ->assertJsonPath('data.parent.mobile', '9876543210')
            ->assertJsonCount(2, 'data.children')
            ->assertJsonPath('data.children.0.id', (string) $this->student->id)
            ->assertJsonPath('data.children.1.name', 'Aanya Sharma')
            ->assertJsonPath('data.children.1.report.student.firstName', 'Aanya');

        // The admin corrects the number: the sibling is no longer linked.
        $this->putJson("/api/v1/admin/students/{$this->student->id}/parent", ['parentName' => 'Sunita Sharma', 'parentMobile' => '9123456780'])->assertOk()
            ->assertJsonPath('data.parent.mobile', '9123456780')
            ->assertJsonCount(1, 'data.children');
        $this->putJson("/api/v1/admin/students/{$this->student->id}/parent", ['parentMobile' => $this->student->mobile])->assertStatus(422);
    }

    public function test_admin_sends_the_report_the_parent_gets_a_preview_link_and_an_email_with_the_pdf(): void
    {
        Storage::fake('local');
        Notification::fake();
        $this->student->profile()->updateOrCreate([], ['parent_name' => 'Sunita Sharma', 'parent_mobile' => '9876543210', 'parent_email' => 'sunita@example.com']);
        $pdf = UploadedFile::fake()->create('report.pdf', 120, 'application/pdf');
        $preview = UploadedFile::fake()->image('preview.jpg', 1200, 630);
        $send = fn (array $files) => $this->post("/api/v1/admin/students/{$this->student->id}/parent-report/pdf", $files, ['Accept' => 'application/json']);

        $this->actingAs($this->student);
        $send(['pdf' => $pdf])->assertForbidden();

        $this->actingAs(User::factory()->superAdmin()->create());
        $send(['pdf' => UploadedFile::fake()->create('notes.txt', 5, 'text/plain')])->assertUnprocessable()->assertJsonValidationErrors(['pdf']);
        $res = $send(['pdf' => $pdf, 'preview' => $preview])->assertCreated()->assertJsonPath('data.emailedTo', 'sunita@example.com');

        // The same PDF goes to the parent's email, attached.
        Notification::assertSentOnDemand(ParentReportNotification::class, function ($n, $channels, $notifiable) {
            $mail = $n->toMail($notifiable);

            return $notifiable->routes['mail'] === 'sunita@example.com' && count($mail->attachments) === 1 && str_contains($mail->subject, 'progress report');
        });

        // The WhatsApp link opens a page whose preview picture is the report; its button opens the PDF.
        $this->app['auth']->forgetGuards();
        $page = $res->json('data.url');
        $this->assertStringContainsString('/report/', $page);
        $this->get($page)->assertOk()->assertSee('property="og:image"', false)->assertSee('/preview.jpg', false)->assertSee('progress report');
        $this->get($page.'/preview.jpg')->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->get($res->json('data.pdfUrl'))->assertOk()->assertHeader('Content-Type', 'application/pdf');

        // A made-up id finds nothing; after 7 days the link stops working.
        $this->get('/report/'.Str::uuid())->assertStatus(410);
        $this->travel(8)->days();
        $this->get($page)->assertStatus(410)->assertSee('expired');
        $this->get($res->json('data.pdfUrl'))->assertStatus(410);
    }

    public function test_referral_gives_only_the_inviter_extra_free_tests_after_verification(): void
    {
        $code = $this->actingAs($this->student)->getJson('/api/v1/referrals')->assertOk()->json('data.code');
        $this->assertSame(5, $this->getJson('/api/v1/subscription')->json('data.freeTestLimit'));

        $friend = User::factory()->unverified()->create(['referred_by' => User::query()->where('referral_code', $code)->value('id')]);
        app(ReferralService::class)->reward($friend);
        app(ReferralService::class)->reward($friend->fresh()); // only once

        // The friend who used the code gets no bonus; the referral is still counted once.
        $this->assertSame(0, (int) $friend->fresh()->bonus_free_tests);
        $this->assertNotNull($friend->fresh()->referral_rewarded_at);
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
