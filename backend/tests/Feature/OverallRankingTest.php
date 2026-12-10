<?php

namespace Tests\Feature;

use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\Subject;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Models\TestResult;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Practice levels (easy → medium → hard) and the leaderboard of a course in badge groups. */
class OverallRankingTest extends TestCase
{
    use RefreshDatabase;

    private EntranceExam $exam;

    /** @var Collection<int, Subject> */
    private Collection $subjects;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        config(['ranking.unlock_percent' => 75, 'testing.practice_questions' => 5]);
        $this->exam = EntranceExam::query()->where('slug', 'jee-main')->firstOrFail();
        config(['badges.exam_ids' => [$this->exam->id]]);
        $this->subjects = Subject::query()->where('entrance_exam_id', $this->exam->id)->where('is_active', true)->orderBy('id')->get();
    }

    /** A graded practice test of a subject at a level. */
    private function practiceResult(User $user, Subject $subject, string $level, float $score, float $max = 100, ?int $correct = null, int $incorrect = 0): TestResult
    {
        $topic = $subject->topics()->firstOrFail();
        $test = Test::query()->firstOrCreate(
            ['subject_id' => $subject->id, 'mode' => Test::MODE_PRACTICE, 'level' => $level, 'entrance_exam_id' => $subject->entrance_exam_id, 'class_id' => $subject->class_id],
            ['category_id' => $this->exam->category_id, 'topic_id' => $topic->id, 'subtopic_id' => $topic->subtopics()->value('id'), 'scope_key' => 'p:test:'.$subject->id.':'.$level, 'title' => 'Practice', 'total_questions' => 25, 'duration_minutes' => 30, 'marks_per_question' => 4, 'negative_marks' => 1],
        );
        $attempt = TestAttempt::query()->create([
            'public_id' => (string) Str::uuid(), 'test_id' => $test->id, 'user_id' => $user->id, 'status' => TestAttempt::SUBMITTED,
            'started_at' => now()->subHour(), 'expires_at' => now()->subMinutes(30), 'submitted_at' => now()->subMinutes(31),
            'difficulty_mix' => [$level => 1], 'engine_strategy' => 'test',
        ]);
        $correct ??= (int) max(0, round($score / 4));

        return TestResult::query()->create([
            'test_attempt_id' => $attempt->id, 'user_id' => $user->id, 'score' => $score, 'max_score' => $max,
            'correct' => $correct, 'incorrect' => $incorrect, 'unattempted' => 0,
            'accuracy' => $correct + $incorrect > 0 ? round($correct * 100 / ($correct + $incorrect), 2) : 0, 'time_taken_seconds' => 600,
            'test_skill_score' => 500, 'overall_skill_score' => 500, 'components' => [], 'topic_performance' => [],
            'difficulty_performance' => [], 'progression' => [], 'strengths' => [], 'improvements' => [],
        ]);
    }

    /** Easy results in every subject of the exam. */
    private function finishLevel(User $user, string $level, float $score, float $max = 100, int $incorrect = 0): void
    {
        foreach ($this->subjects as $subject) {
            $this->practiceResult($user, $subject, $level, $score, $max, null, $incorrect);
        }
    }

    private function board(User $viewer): array
    {
        return $this->actingAs($viewer)
            ->getJson('/api/v1/leaderboard/overall?category=entrance&ownerId='.$this->exam->id)
            ->assertOk()->json('data');
    }

    /** A student with this many points (Bronze 1 is 0–99, Bronze 2 is 100–199 …). */
    private function student(int $points, string $name = 'Student'): User
    {
        $user = $this->withPackages(User::factory()->create(['name' => $name]));
        $user->forceFill(['total_points' => $points])->save();

        return $user;
    }

    /** Start a practice test of the first subject; without a level it is chosen from the student's marks. */
    private function startPractice(User $student, ?string $level): TestResponse
    {
        return $this->actingAs($student)->postJson('/api/v1/attempts', array_filter([
            'category' => 'entrance', 'exam_id' => $this->exam->id, 'subject_id' => $this->subjects->first()->id,
            'mode' => 'practice', 'level' => $level,
        ]));
    }

    /** @param  array<string, mixed>  $attempt */
    private function levelOf(array $attempt): string
    {
        return TestAttempt::query()->where('public_id', $attempt['id'])->firstOrFail()->test->level;
    }

    public function test_the_practice_level_is_chosen_from_the_students_marks(): void
    {
        $student = $this->withPackages(User::factory()->create(), examSlugs: ['jee-main']);
        $subject = $this->subjects->first();

        // No marks yet: easy.
        $first = $this->startPractice($student, null)->assertCreated()->json('data');
        $this->assertSame('easy', $this->levelOf($first));
        $this->postJson("/api/v1/attempts/{$first['id']}/submit")->assertOk();

        // More than 75% in easy: the next test is medium on its own.
        $this->practiceResult($student, $subject, 'easy', 80);
        $second = $this->startPractice($student, null)->assertCreated()->json('data');
        $this->assertSame('medium', $this->levelOf($second));
        $this->assertStringEndsWith('Practice test · Medium', $second['title']);
    }

    public function test_a_level_opens_only_after_more_than_the_unlock_percent_below(): void
    {
        $student = $this->withPackages(User::factory()->create(), examSlugs: ['jee-main']);
        $subject = $this->subjects->first();

        $this->startPractice($student, 'medium')->assertForbidden()->assertJsonPath('code', 'level_locked');

        // Exactly 75% is not enough; more than 75% opens medium (hard stays locked).
        $this->practiceResult($student, $subject, 'easy', 75);
        $this->startPractice($student, 'medium')->assertForbidden();
        $this->practiceResult($student, $subject, 'easy', 76);

        $this->getJson('/api/v1/tests/modes?subject_id='.$subject->id)->assertOk()
            ->assertJsonPath('data.practice.levels.easy.open', true)
            ->assertJsonPath('data.practice.levels.easy.best', 76)
            ->assertJsonPath('data.practice.levels.medium.open', true)
            ->assertJsonPath('data.practice.levels.hard.open', false);
        $this->startPractice($student, 'hard')->assertForbidden();

        $attempt = $this->startPractice($student, 'medium')->assertCreated()->json('data');
        $difficulties = Question::query()->whereIn('id', collect($attempt['questions'])->pluck('id'))->pluck('difficulty')->unique()->values()->all();
        $this->assertSame(['medium'], $difficulties);
    }

    public function test_only_students_with_every_subject_done_are_ranked(): void
    {
        $done = $this->student(20, 'asha  verma');
        $partial = $this->student(30);
        $this->finishLevel($done, 'easy', 60);
        $this->practiceResult($partial, $this->subjects->first(), 'easy', 100);

        $data = $this->board($partial);
        $this->assertSame('Bronze 1', $data['group']['label']);
        $this->assertCount(1, $data['rows']);
        $this->assertSame('Asha Verma', $data['rows'][0]['name']);
        $this->assertSame('easy', $data['rows'][0]['level']);
        $this->assertSame($this->subjects->count(), $data['rows'][0]['completedSubjects']);

        // Not ranked: progress at Easy instead of a rank.
        $this->assertFalse($data['me']['ranked']);
        $this->assertNull($data['me']['rank']);
        $this->assertSame('incomplete', $data['me']['reason']);
        $this->assertSame('easy', $data['me']['progressLevel']);
        $this->assertSame(1, $data['me']['completedSubjects']);
        $this->assertSame($this->subjects->count(), $data['me']['requiredSubjects']);
    }

    public function test_students_are_ranked_only_within_their_badge(): void
    {
        $bronzeOne = $this->student(50);
        $otherBronzeOne = $this->student(10);
        $bronzeTwo = $this->student(150);
        foreach ([$bronzeOne, $otherBronzeOne, $bronzeTwo] as $s) {
            $this->finishLevel($s, 'easy', 80);
        }

        $data = $this->board($bronzeTwo);
        $this->assertSame('Bronze 2', $data['group']['label']);
        $this->assertSame(1, $data['totalRanked']);
        $this->assertSame(1, $data['me']['rank']);

        $data = $this->board($otherBronzeOne);
        $this->assertSame('Bronze 1', $data['group']['label']);
        $this->assertSame([50, 10], array_column($data['rows'], 'points'));
        $this->assertSame(2, $data['me']['rank']);
    }

    public function test_points_then_percentage_decide_and_ties_share_a_rank(): void
    {
        $a = $this->student(50);
        $b = $this->student(40);
        $c = $this->student(40);
        $d = $this->student(30);
        $e = $this->student(30);
        $f = $this->student(30);

        // Most points first, whatever the %. Retakes never add marks: the best attempt counts.
        $this->finishLevel($a, 'easy', 70);
        $this->finishLevel($a, 'easy', 40);
        // Same points: the higher % comes first; the practice level (medium) does not decide.
        $this->finishLevel($b, 'easy', 90);
        $this->finishLevel($b, 'medium', 50);
        $this->finishLevel($c, 'easy', 95);
        // Same points and %: equal accuracy shares the rank, lower accuracy comes after.
        $this->finishLevel($d, 'easy', 80);
        $this->finishLevel($e, 'easy', 80);
        $this->finishLevel($f, 'easy', 80, 100, 10);

        $rows = $this->board($a)['rows'];
        $this->assertSame(
            [[1, 50, 'easy', 70], [2, 40, 'easy', 95], [3, 40, 'medium', 50], [4, 30, 'easy', 80], [4, 30, 'easy', 80], [6, 30, 'easy', 80]],
            array_map(fn ($r) => [$r['rank'], $r['points'], $r['level'], (int) $r['percentage']], $rows),
        );
    }

    public function test_medium_counts_only_when_easy_was_cleared_in_every_subject(): void
    {
        $student = $this->student(10);
        foreach ($this->subjects as $i => $subject) {
            $this->practiceResult($student, $subject, 'easy', $i === 0 ? 70 : 90);
        }
        $this->finishLevel($student, 'medium', 95);

        $data = $this->board($student);
        $this->assertSame('easy', $data['me']['level']);
        $this->assertSame('medium', $data['me']['progressLevel']);
    }

    public function test_unsubmitted_tests_and_other_courses_do_not_count(): void
    {
        $student = $this->student(10);
        $this->finishLevel($student, 'easy', 70);
        // A better result in another course (NEET) changes nothing here.
        $neet = Subject::query()->where('entrance_exam_id', EntranceExam::query()->where('slug', 'neet')->value('id'))->firstOrFail();
        $this->practiceResult($student, $neet, 'easy', 100);
        // Nor does an attempt still in progress (it has no result).
        $test = Test::query()->where('subject_id', $this->subjects->first()->id)->where('level', 'easy')->firstOrFail();
        TestAttempt::query()->create([
            'public_id' => (string) Str::uuid(), 'test_id' => $test->id, 'user_id' => $student->id,
            'status' => TestAttempt::IN_PROGRESS, 'started_at' => now(), 'expires_at' => now()->addHour(), 'difficulty_mix' => [], 'engine_strategy' => 'test',
        ]);

        $data = $this->board($student);
        $this->assertSame(70, (int) $data['rows'][0]['percentage']);
        $this->assertSame(1, $data['totalRanked']);

        // A new result is picked up straight away (no stale cache).
        $this->finishLevel($student, 'easy', 90);
        $this->assertSame(90, (int) $this->board($student)['rows'][0]['percentage']);
    }
}
