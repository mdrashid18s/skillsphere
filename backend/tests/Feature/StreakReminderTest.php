<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Profile;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Models\TestResult;
use App\Models\User;
use App\Notifications\StreakReminderNotification;
use App\Services\Scoring\StreakReminderService;
use Carbon\CarbonImmutable;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class StreakReminderTest extends TestCase
{
    use RefreshDatabase;

    private function seedStudentWithResult(CarbonImmutable $completedAt, bool $notifyStreak = true): User
    {
        $this->seed(CatalogSeeder::class);
        $sub = $this->subtopicOf('ohms-law', examSlug: 'jee-main');
        $student = User::factory()->create(['email_verified_at' => now()]);
        Profile::query()->create(['user_id' => $student->id, 'notify_streak' => $notifyStreak]);

        $test = Test::query()->forceCreate([
            'category_id' => Category::query()->value('id'),
            'entrance_exam_id' => $sub->topic->subject->entrance_exam_id,
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
            'subtopic_id' => $sub->id,
            'title' => 'Streak check test',
            'total_questions' => 10,
            'duration_minutes' => 15,
            'marks_per_question' => 4,
            'negative_marks' => 1,
        ]);

        $attempt = TestAttempt::query()->forceCreate([
            'public_id' => fake()->uuid(),
            'user_id' => $student->id,
            'test_id' => $test->id,
            'status' => TestAttempt::SUBMITTED,
            'started_at' => $completedAt->subMinutes(10),
            'submitted_at' => $completedAt,
            'expires_at' => $completedAt->addMinutes(20),
            'difficulty_mix' => ['easy' => 40, 'medium' => 40, 'hard' => 20],
            'engine_strategy' => 'threshold',
        ]);

        TestResult::query()->forceCreate([
            'test_attempt_id' => $attempt->id,
            'user_id' => $student->id,
            'score' => 20,
            'max_score' => 40,
            'correct' => 5,
            'incorrect' => 0,
            'unattempted' => 5,
            'accuracy' => 100,
            'time_taken_seconds' => 600,
            'test_skill_score' => 500,
            'overall_skill_score' => 500,
            'skill_score_delta' => 10,
            'components' => ['accuracy' => 1, 'difficulty' => 0.5, 'speed' => 0.8, 'consistency' => 0.8],
            'topic_performance' => [],
            'difficulty_performance' => [],
            'progression' => [],
            'strengths' => [],
            'improvements' => [],
            'created_at' => $completedAt,
            'updated_at' => $completedAt,
        ]);

        return $student;
    }

    public function test_reminds_student_once_per_window_when_streak_nears_expiry(): void
    {
        Notification::fake();

        // Monday 09:00 IST -> expires Tuesday 15:00 IST (30h). At Tuesday 10:00 IST, 5h left (< 8h).
        $testAt = CarbonImmutable::parse('2026-11-30 09:00:00', 'Asia/Kolkata')->utc();
        $now = CarbonImmutable::parse('2026-12-01 10:00:00', 'Asia/Kolkata')->utc();
        $student = $this->seedStudentWithResult($testAt, notifyStreak: true);

        $service = app(StreakReminderService::class);
        $this->assertSame(1, $service->sendDueReminders($now));

        Notification::assertSentTo($student, StreakReminderNotification::class, function ($n) use ($student) {
            return $n->via($student) === ['database', 'mail'];
        });

        // Running again an hour later in the same window must not duplicate.
        $this->assertSame(0, $service->sendDueReminders($now->addHour()));
    }

    public function test_respects_email_opt_out_and_skips_sunday_rest_day(): void
    {
        Notification::fake();

        // Friday 20:00 IST -> Sunday 02:00 IST (30h without counting Sunday -> expires Monday 02:00 IST).
        // On Sunday 20:00 IST, restDayToday is true so no reminder should go out.
        $testAt = CarbonImmutable::parse('2026-11-27 20:00:00', 'Asia/Kolkata')->utc();
        $sunday = CarbonImmutable::parse('2026-11-29 20:00:00', 'Asia/Kolkata')->utc();
        $student = $this->seedStudentWithResult($testAt, notifyStreak: false);

        $service = app(StreakReminderService::class);
        $this->assertSame(0, $service->sendDueReminders($sunday));

        // Monday 00:30 IST (1.5h left, no longer Sunday) -> in-app bell only (mail opted out).
        $monday = CarbonImmutable::parse('2026-11-30 00:30:00', 'Asia/Kolkata')->utc();
        $this->assertSame(1, $service->sendDueReminders($monday));

        Notification::assertSentTo($student, StreakReminderNotification::class, function ($n) use ($student) {
            return $n->via($student) === ['database'];
        });
    }
}
