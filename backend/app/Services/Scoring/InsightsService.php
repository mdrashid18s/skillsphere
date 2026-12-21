<?php

namespace App\Services\Scoring;

use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\SkillScore;
use App\Models\TestResult;
use App\Models\Topic;
use App\Models\User;
use App\Support\LocalTime;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Read models for the student dashboard and the Skill Score page (GET /dashboard, GET /skill-score). */
class InsightsService
{
    /** Tests a student aims to complete each week (dashboard "This week" bar). */
    public const WEEKLY_GOAL = 6;

    public function __construct(
        private readonly SkillScoreService $skill,
        private readonly ProgressService $progress,
        private readonly StreakService $streaks,
    ) {}

    public function dashboard(User $user): array
    {
        $course = $this->progress->courseFor($user);
        $results = $this->results($user, $course);
        $overall = $this->overall($user);
        $firstScore = $results->first()?->overall_skill_score ?? 0;
        $latestScore = $results->last()?->overall_skill_score ?? 0;
        $growthPercentage = ($results->count() > 1 && $firstScore > 0)
            ? (int) round((($latestScore - $firstScore) / $firstScore) * 100)
            : 0;

        $overallPct = fn (Collection $rs): float => $rs->isEmpty() ? 0.0 : (float) $rs->avg(fn (TestResult $r) => self::percent($r));

        // The overall percentage after each test (the running average of the marks %), with the class's at that time.
        $history = $results->values()->map(function (TestResult $r, int $i) use ($results, $user, $overallPct) {
            $now = round($overallPct($results->slice(0, $i + 1)), 1);
            $before = $i > 0 ? round($overallPct($results->slice(0, $i)), 1) : null;

            return [
                'testNumber' => $i + 1,
                'date' => $r->created_at->toIso8601String(),
                'score' => $now,
                'testPercent' => round(self::percent($r), 1),
                'delta' => $before === null ? 0 : round($now - $before, 1),
                'accuracy' => (int) round($r->accuracy),
                'subject' => $r->attempt?->test?->subject?->name ?? 'General',
                'classAverage' => $this->classPercentAverage($user, $r),
            ];
        })->values();
        $mastery = $this->mastery($user, $results);
        // The best test so far (highest marks %; the latest one on a tie).
        $best = $results->sortBy([fn ($a, $b) => self::percent($b) <=> self::percent($a), fn ($a, $b) => $b->id <=> $a->id])->first();

        $subjectIds = $results->pluck('attempt.test.subject_id')->unique()->filter();
        $totalTopics = $subjectIds->isNotEmpty() ? Topic::query()->whereIn('subject_id', $subjectIds)->count() : 0;

        $courseName = fn (bool $class, int $id) => $class ? SchoolClass::query()->whereKey($id)->value('name') : EntranceExam::query()->whereKey($id)->value('short_name');
        $courseData = $course ? [
            'category' => $course[0] ? 'class' : 'entrance',
            'id' => (string) $course[1],
            'name' => $courseName($course[0], $course[1]) ?? ($course[0] ? "Class {$course[1]}" : 'Entrance Exam'),
        ] : null;
        $streak = $this->streaks->forUser($user);

        return [
            'isFirstTime' => $results->isEmpty(),
            'course' => $courseData,
            'skillScore' => $overall,
            'skillScoreDelta' => (int) ($results->last()?->skill_score_delta ?? 0),
            'growthPercentage' => $growthPercentage,
            'testsCompleted' => $results->count(),
            'averageAccuracy' => (int) round($results->avg('accuracy') ?? 0),
            // Overall percentage: the average of each test's marks as a % of its maximum (a negative total counts as 0),
            // and how much the last test moved it.
            'overallPercent' => round($overallPct($results), 1),
            'overallPercentDelta' => $results->count() > 1 ? round($overallPct($results) - $overallPct($results->slice(0, -1)), 1) : 0.0,
            // Points gained or lost since the first test.
            'overallPercentGrowth' => $results->count() > 1 ? round($overallPct($results) - self::percent($results->first()), 1) : 0.0,
            'bestTest' => $best ? [
                'percent' => round(self::percent($best), 1),
                'title' => $best->attempt?->test?->title,
                'attemptId' => $best->attempt?->public_id,
                'date' => $best->created_at->toIso8601String(),
            ] : null,
            'weeklyGoal' => ['completed' => $results->where('created_at', '>=', LocalTime::now()->startOfWeek()->utc())->count(), 'target' => self::WEEKLY_GOAL],
            'learningProgress' => $totalTopics ? (int) round($mastery->count() / $totalTopics * 100) : 0,
            // Streak is about daily practice, so it counts tests from every course (rules: StreakService).
            'streakDays' => $streak['days'],
            'streak' => $streak,
            'recentResults' => [], // filled by controller from GET /attempts to avoid duplication
            'subjectPerformance' => $this->subjects($user, $results),
            'topicMastery' => $mastery->take(8)->values(),
            'skillHistory' => $history,
            'recommended' => $this->recommendations($results, $mastery),
        ];
    }

    public function skill(User $user): array
    {
        $course = $this->progress->courseFor($user);
        $results = $this->results($user, $course);
        $recent = $results->take(-5);
        $avg = fn (string $k) => $recent->isEmpty() ? 0 : (int) round($recent->avg(fn ($r) => $r->components[$k] ?? 0) * 100);
        $overall = $this->overall($user);
        $firstScore = $results->first()?->overall_skill_score ?? 0;
        $latestScore = $results->last()?->overall_skill_score ?? 0;
        $growthPercentage = ($results->count() > 1 && $firstScore > 0)
            ? (int) round((($latestScore - $firstScore) / $firstScore) * 100)
            : 0;

        $history = $results->map(function (TestResult $r, int $i) use ($results, $user) {
            $prevScore = $i > 0 ? $results[$i - 1]->overall_skill_score : null;
            $diff = $prevScore !== null ? ($r->overall_skill_score - $prevScore) : 0;

            return [
                'testNumber' => $i + 1,
                'date' => $r->created_at->toIso8601String(),
                'score' => $r->overall_skill_score,
                'delta' => $diff,
                'accuracy' => (int) round($r->accuracy),
                'subject' => $r->attempt?->test?->subject?->name ?? 'General',
                'classAverage' => $this->classSkillAverage($user, $r),
            ];
        })->values();

        return [
            'overall' => $overall,
            'level' => SkillScoreService::level($overall / 10),
            'growthPercentage' => $growthPercentage,
            'accuracy' => $avg('accuracy'),
            'consistency' => $avg('consistency'),
            'speed' => $avg('speed'),
            'weights' => $this->skill->weights(),
            'subjects' => $this->subjects($user, $results),
            'topics' => $this->mastery($user, $results)->values(),
            'history' => $history,
        ];
    }

    /**
     * The class average at the time of this result: the latest overall skill score of every other
     * student of the same class or exam, as it stood then. Null when nobody else has tested yet.
     */
    private function classSkillAverage(User $user, TestResult $r): ?int
    {
        $others = $this->othersInCourse($user, $r);
        if ($others === null) {
            return null;
        }
        $at = (string) $r->getRawOriginal('created_at');
        // Each other student's latest result up to then.
        $latest = $others->filter(fn ($x) => $x->created_at <= $at)->groupBy('user_id')->map(fn ($rows) => $rows->sortByDesc('id')->first());
        $avg = $latest->isEmpty() ? null : $latest->avg('overall_skill_score');

        return $avg === null ? null : (int) round((float) $avg);
    }

    /** A test's marks as a % of the maximum (a negative total counts as 0). */
    public static function percent(TestResult $r): float
    {
        return $r->max_score ? max(0, (float) $r->score) / $r->max_score * 100 : 0.0;
    }

    /**
     * The class average at the time of this result: the average marks % of every other student of the
     * same class or exam, over their tests up to then. Null when nobody else has tested yet.
     */
    private function classPercentAverage(User $user, TestResult $r): ?float
    {
        $others = $this->othersInCourse($user, $r);
        if ($others === null) {
            return null;
        }
        $at = (string) $r->getRawOriginal('created_at');
        $rows = $others->filter(fn ($x) => $x->created_at <= $at);

        return $rows->isEmpty() ? null : round((float) $rows->avg(fn ($x) => $x->max_score ? max(0, (float) $x->score) / $x->max_score * 100 : 0), 1);
    }

    /** @var array<string, Collection<int, object>> Other students' results per course, read once per request. */
    private array $courseResults = [];

    /**
     * Every result of the other students of this result's class or exam (one query per course, instead of
     * one per point of the student's history). Null when the test is gone.
     *
     * @return Collection<int, object{id: int, user_id: int, created_at: string, score: float, max_score: float, overall_skill_score: ?int}>|null
     */
    private function othersInCourse(User $user, TestResult $r): ?Collection
    {
        $test = $r->attempt?->test;
        if (! $test) {
            return null;
        }
        [$column, $courseId] = $test->class_id ? ['tests.class_id', $test->class_id] : ['tests.entrance_exam_id', $test->entrance_exam_id];

        return $this->courseResults["{$user->id}|{$column}|{$courseId}"] ??= DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->join('users', 'users.id', '=', 'test_results.user_id')
            ->where($column, $courseId)
            ->where('test_results.user_id', '!=', $user->id)
            ->where('users.role', User::ROLE_STUDENT)
            ->get(['test_results.id', 'test_results.user_id', 'test_results.created_at', 'test_results.score', 'test_results.max_score', 'test_results.overall_skill_score']);
    }

    /** @return Collection<int, TestResult> oldest first */
    private function results(User $user, ?array $course = null): Collection
    {
        return TestResult::query()->with(['attempt.test.subject', 'attempt.test.schoolClass', 'attempt.test.entranceExam'])
            ->where('user_id', $user->id)
            ->when($course, function ($q) use ($course) {
                [$isClass, $courseId] = $course;
                $q->whereHas('attempt.test', function ($tq) use ($isClass, $courseId) {
                    if ($isClass) {
                        $tq->where('class_id', $courseId);
                    } else {
                        $tq->where('entrance_exam_id', $courseId);
                    }
                });
            })
            ->oldest('id')->get();
    }

    private function overall(User $user): int
    {
        return (int) SkillScore::query()->where('user_id', $user->id)->where('level', SkillScore::OVERALL)->value('score');
    }

    private function mastery(User $user, ?Collection $results = null): Collection
    {
        $subjectIds = $results ? $results->pluck('attempt.test.subject_id')->unique()->filter() : collect();

        // Mastery is kept per internal group; students see it per topic (weighted by questions answered).
        return SkillScore::query()->with('subtopic.topic.subject')
            ->where('user_id', $user->id)->where('level', SkillScore::SUBTOPIC)
            ->when($subjectIds->isNotEmpty(), function ($q) use ($subjectIds) {
                $q->whereHas('subtopic.topic', fn ($tq) => $tq->whereIn('subject_id', $subjectIds));
            })
            ->get()
            ->filter(fn (SkillScore $s) => $s->subtopic?->topic !== null)
            ->groupBy(fn (SkillScore $s) => $s->subtopic->topic_id)
            ->map(function (Collection $rows) {
                $topic = $rows->first()->subtopic->topic;
                $answered = (int) $rows->sum('questions_attempted');
                $score = $answered ? (int) round($rows->sum(fn ($r) => $r->score * $r->questions_attempted) / $answered) : (int) round($rows->avg('score'));

                return [
                    'subject' => $topic->subject->name,
                    'topic' => $topic->name,
                    'topicId' => (string) $topic->id,
                    // With topicId: opens the topic's page (its wrong and unanswered questions).
                    'subjectId' => (string) $topic->subject_id,
                    'mastery' => $score,
                    'level' => SkillScoreService::level($score),
                    'questionsAttempted' => $answered,
                ];
            })
            ->sortByDesc('questionsAttempted')->values();
    }

    private function subjects(User $user, Collection $results): array
    {
        $subjectIds = $results->pluck('attempt.test.subject_id')->unique()->filter();
        $scores = SkillScore::query()->with('subject')
            ->where('user_id', $user->id)
            ->where('level', SkillScore::SUBJECT)
            ->when($subjectIds->isNotEmpty(), fn ($q) => $q->whereIn('subject_id', $subjectIds))
            ->get();
        $monthAgo = now()->subDays(30);

        return $scores->map(function (SkillScore $s) use ($results, $monthAgo) {
            $own = $results->filter(fn ($r) => $r->attempt->test->subject_id === $s->subject_id);
            $old = $own->where('created_at', '<', $monthAgo);

            return [
                'subject' => $s->subject->name,
                'score' => $s->score,
                'accuracy' => (int) round($own->avg('accuracy') ?? 0),
                'testsTaken' => $own->count(),
                'trend' => $old->isEmpty() ? 0 : (int) round($s->score - $old->avg('test_skill_score')),
            ];
        })->values()->all();
    }

    private function recommendations(Collection $results, Collection $mastery): array
    {
        $last = $results->last()?->attempt?->test;
        if (! $last) {
            return [];
        }
        $base = array_filter([
            'category' => $last->class_id ? 'class' : 'entrance',
            'classId' => $last->class_id ? (string) $last->class_id : null,
            'boardId' => $last->board_id ? (string) $last->board_id : null,
            'examId' => $last->entrance_exam_id ? (string) $last->entrance_exam_id : null,
        ]);
        // Each recommendation is a topic test on one whole topic.
        $selection = function (int $topicId) use ($base) {
            $topic = Topic::query()->find($topicId);

            return $topic ? $base + ['subjectId' => (string) $topic->subject_id, 'topicId' => (string) $topic->id, 'mode' => 'topic'] : null;
        };

        $recs = [];
        if ($weak = $mastery->sortBy('mastery')->first()) {
            $recs[] = ['id' => 'rec-weak', 'title' => $weak['topic'], 'subject' => $weak['subject'], 'reason' => "Mastery {$weak['mastery']}% – strengthen the fundamentals here first.", 'difficultyHint' => 'Build foundations', 'selection' => $selection((int) $weak['topicId'])];
        }
        $practised = $mastery->pluck('topicId')->flip();
        $fresh = Topic::query()->where('subject_id', $last->subject_id)->where('is_active', true)->orderBy('sort_order')->get()->first(fn ($t) => ! isset($practised[(string) $t->id]));
        if ($fresh) {
            $recs[] = ['id' => 'rec-new', 'title' => $fresh->name, 'subject' => $last->subject->name, 'reason' => "You haven't practised this topic yet.", 'difficultyHint' => 'Level up', 'selection' => $selection($fresh->id)];
        }
        if (($strong = $mastery->sortByDesc('mastery')->first()) && $strong['topic'] !== ($weak['topic'] ?? null)) {
            $recs[] = ['id' => 'rec-strong', 'title' => $strong['topic'], 'subject' => $strong['subject'], 'reason' => "You're at {$strong['mastery']}% – expect a harder mix next time.", 'difficultyHint' => 'Challenge', 'selection' => $selection((int) $strong['topicId'])];
        }

        return array_values(array_filter($recs, fn ($r) => $r['selection'] !== null));
    }
}
