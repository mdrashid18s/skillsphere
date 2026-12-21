<?php

namespace App\Services\Scoring;

use App\Http\Resources\ReviewQuestionResource;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\StudentAnswer;
use App\Models\Subject;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Models\Topic;
use App\Models\User;
use App\Support\Section;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The student's progress page, for the course chosen in My Profile (see courseFor()):
 * overall score, rank among students of that course, focus area, subject cards (score per test,
 * topics proficient / to look at) and every test against the class average of the same test.
 * Scores are percentages of the maximum score (negative totals count as 0).
 */
class ProgressService
{
    public const PROFICIENT = 80;

    public const PROGRESSING = 60;

    /** @var array<int, int|null> Class id by level, looked up once per instance (courseFor() runs for many students on admin lists). */
    private array $classIdByLevel = [];

    /** @var array<string, int|null> Exam id by short name or name, looked up once per instance. */
    private array $examIdByName = [];

    /** proficient (80+), progressing (60–79) or attention (below 60). */
    public static function band(?float $pct): ?string
    {
        if ($pct === null) {
            return null;
        }

        return $pct >= self::PROFICIENT ? 'proficient' : ($pct >= self::PROGRESSING ? 'progressing' : 'attention');
    }

    /**
     * The course the page is about: the one chosen in My Profile. A course picked with the course switch
     * (profiles.active_track) is always used as it is. Otherwise, with both a class and an exam chosen,
     * the one tested in most recently; when the profile's courses have no tests yet (the student changed
     * course), the course of the last test, so the page isn't empty, and the third item is then the
     * profile course it stands in for. With none chosen, the course of the last test.
     *
     * @return array{0: bool, 1: int, 2?: array{0: bool, 1: int}}|null [is a class, class or exam id, profile course]
     */
    public function courseFor(User $user): ?array
    {
        $profile = $user->loadMissing('profile')->profile;
        $class = $profile?->current_class
            ? ($this->classIdByLevel[(int) $profile->current_class] ??= SchoolClass::query()->where('level', $profile->current_class)->value('id'))
            : null;
        $exam = $profile?->target_exam
            ? ($this->examIdByName[(string) $profile->target_exam] ??= EntranceExam::query()->where('short_name', $profile->target_exam)->orWhere('name', $profile->target_exam)->value('id'))
            : null;

        // On the Classes or the Entrance site: only a course of that kind — the profile's, else the one of
        // the last test of that kind — never the other kind (see App\Support\Section).
        $section = Section::for($user);
        if ($section !== null) {
            $isClass = $section === Section::CLASSES;
            $own = $isClass ? $class : $exam;
            if ($own) {
                return [$isClass, (int) $own];
            }
            $column = $isClass ? 'tests.class_id' : 'tests.entrance_exam_id';
            $lastOfKind = DB::table('test_results')->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
                ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
                ->where('test_results.user_id', $user->id)->whereNotNull($column)
                ->orderByDesc('test_attempts.submitted_at')->orderByDesc('test_results.id')
                ->value($column);

            return $lastOfKind ? [$isClass, (int) $lastOfKind] : null;
        }

        // Switched in My Profile: exactly that course.
        if ($profile?->active_track === 'class' && $class) {
            return [true, (int) $class];
        }
        if ($profile?->active_track === 'exam' && $exam) {
            return [false, (int) $exam];
        }

        // If active_track is not explicitly set, strictly follow profile choices without leaking other courses.
        if ($class && ! $exam) {
            return [true, (int) $class];
        }
        if ($exam && ! $class) {
            return [false, (int) $exam];
        }
        if ($class && $exam) {
            return [true, (int) $class];
        }

        $last = DB::table('test_results')->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where('test_results.user_id', $user->id)
            ->orderByDesc('test_attempts.submitted_at')->orderByDesc('test_results.id')
            ->first(['tests.class_id', 'tests.entrance_exam_id']);

        return $last ? [$last->class_id !== null, (int) ($last->class_id ?? $last->entrance_exam_id)] : null;
    }

    /** @return array<string, mixed> */
    public function for(User $user): array
    {
        $picked = $this->courseFor($user);
        if (! $picked) {
            return ['course' => null, 'overall' => null, 'rank' => null, 'completed' => 0, 'classAverage' => null, 'best' => null, 'focus' => null, 'subjects' => [], 'tests' => []];
        }

        [$isClass, $courseId] = $picked;
        $column = $isClass ? 'tests.class_id' : 'tests.entrance_exam_id';
        $courseName = fn (bool $class, int $id) => $class ? SchoolClass::query()->whereKey($id)->value('name') : EntranceExam::query()->whereKey($id)->value('short_name');
        $course = [
            'category' => $isClass ? 'class' : 'entrance',
            'id' => (string) $courseId,
            'name' => $courseName($isClass, $courseId),
            // Set when the profile's course has no tests yet and this course (where the tests are) is shown instead.
            'profileCourse' => isset($picked[2]) ? $courseName($picked[2][0], $picked[2][1]) : null,
        ];

        $mine = $this->myResults($user, $column, $courseId);
        if ($mine->isEmpty()) {
            // The course chosen in the profile has no tests yet.
            return ['course' => $course, 'overall' => null, 'rank' => null, 'completed' => 0, 'classAverage' => null, 'best' => null, 'focus' => null, 'subjects' => [], 'tests' => []];
        }
        $cohort = $this->cohortAverages($user, $mine->pluck('test_id')->unique()->all());
        $board = $this->board($column, $courseId);
        $topics = $this->topics($user, $column, $courseId);

        $tests = $mine->map(fn ($r) => [
            'id' => $r->public_id,
            'title' => $r->title,
            'subject' => $r->subject,
            'subjectId' => (string) $r->subject_id,
            'mode' => $r->mode ?? Test::MODE_TOPIC,
            'date' => $r->submitted_at,
            'score' => $r->pct,
            'classAverage' => isset($cohort[$r->test_id]) ? round($cohort[$r->test_id], 1) : null,
        ])->values();

        $subjects = $mine->groupBy('subject_id')->map(function (Collection $rows, $subjectId) use ($topics) {
            $avg = round((float) $rows->avg('pct'), 1);
            $subjectTopics = $topics->get($subjectId, collect());

            return [
                'id' => (string) $subjectId,
                'name' => $rows->first()->subject,
                'score' => $avg,
                'band' => self::band($avg),
                'tests' => $rows->count(),
                'points' => $rows->map(fn ($r) => ['date' => $r->submitted_at, 'score' => $r->pct])->values()->all(),
                'topicsProficient' => $subjectTopics->filter(fn ($t) => $t['accuracy'] >= self::PROFICIENT)->count(),
                'topicsToLookAt' => $subjectTopics->filter(fn ($t) => $t['accuracy'] < self::PROGRESSING)->count(),
            ];
        })->sortBy('name')->values();

        $overall = round((float) $mine->avg('pct'), 1);
        $rank = $board->search(fn ($b) => (int) $b->user_id === $user->id);

        // Focus area: the weakest subject below "proficient", with the test that showed it.
        $weakest = $subjects->filter(fn ($s) => $s['band'] !== 'proficient')->sortBy('score')->first();
        $focus = null;
        if ($weakest) {
            $test = $mine->where('subject_id', (int) $weakest['id'])->sortBy('pct')->first();
            $focus = [
                'subjectId' => $weakest['id'],
                'subject' => $weakest['name'],
                'score' => $weakest['score'],
                'band' => $weakest['band'],
                'testTitle' => $test?->title,
                'testScore' => $test?->pct,
                'testDate' => $test?->submitted_at,
            ];
        }

        return [
            'course' => $course,
            'overall' => ['score' => $overall, 'band' => self::band($overall), 'tests' => $mine->count()],
            'rank' => $rank === false ? null : ['position' => $rank + 1, 'of' => $board->count()],
            'completed' => $mine->count(),
            'classAverage' => $board->isEmpty() ? null : round((float) $board->avg('avg_pct'), 1),
            'best' => $mine->isEmpty() ? null : (float) $mine->max('pct'),
            'focus' => $focus,
            'subjects' => $subjects->all(),
            'tests' => $tests->all(),
        ];
    }

    /**
     * One subject in detail: every topic the student has answered questions in, with their accuracy,
     * how many tests and questions it came from, and the class average for the same topic
     * (other students' accuracy in it). Topics are grouped by band on the page.
     *
     * @return array<string, mixed>
     */
    public function subject(User $user, Subject $subject): array
    {
        $topicRows = fn (bool $mine) => DB::table('student_answers')
            ->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->join('questions', 'questions.id', '=', 'student_answers.question_id')
            ->join('subtopics', 'subtopics.id', '=', 'questions.subtopic_id')
            ->join('topics', 'topics.id', '=', 'subtopics.topic_id')
            ->join('users', 'users.id', '=', 'test_attempts.user_id')
            ->where('questions.subject_id', $subject->id)
            ->where('test_attempts.status', '!=', 'in_progress')
            ->whereNotNull('student_answers.is_correct')
            ->when($mine, fn ($q) => $q->where('test_attempts.user_id', $user->id), fn ($q) => $q->where('test_attempts.user_id', '!=', $user->id)->where('users.role', User::ROLE_STUDENT))
            ->groupBy('topics.id', 'topics.name', 'topics.sort_order')
            ->selectRaw('topics.id, topics.name, topics.sort_order, SUM(CASE WHEN student_answers.is_correct = 1 THEN 1 ELSE 0 END) AS correct, COUNT(*) AS total, COUNT(DISTINCT test_attempts.id) AS tests')
            ->get()->keyBy('id');

        $mine = $topicRows(true);
        $others = $topicRows(false);

        $topics = $mine->map(function ($t) use ($others) {
            $accuracy = $t->total ? round($t->correct * 100 / $t->total, 1) : 0.0;
            $other = $others->get($t->id);

            return [
                'id' => (string) $t->id,
                'name' => $t->name,
                'score' => $accuracy,
                'band' => self::band($accuracy),
                'tests' => (int) $t->tests,
                'questions' => (int) $t->total,
                'classAverage' => $other && $other->total ? round($other->correct * 100 / $other->total, 1) : null,
                'order' => (int) $t->sort_order,
            ];
        })->sortBy([['score', 'desc'], ['order', 'asc']])->values()->map(fn ($t) => array_diff_key($t, ['order' => 0]));

        $results = DB::table('test_results')->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where('test_results.user_id', $user->id)->where('tests.subject_id', $subject->id)
            ->get(['test_results.score', 'test_results.max_score']);
        $average = $results->isEmpty() ? null : round((float) $results->avg(fn ($r) => $r->max_score > 0 ? max(0, min(100, $r->score * 100 / $r->max_score)) : 0), 1);

        // Every question of this subject in the student's submitted tests, answered or left blank.
        $questionsTotal = DB::table('student_answers')
            ->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->join('questions', 'questions.id', '=', 'student_answers.question_id')
            ->where('test_attempts.user_id', $user->id)
            ->where('test_attempts.status', '!=', 'in_progress')
            ->where('questions.subject_id', $subject->id)
            ->count();

        return [
            'subject' => ['id' => (string) $subject->id, 'name' => $subject->name],
            'average' => $average,
            'band' => self::band($average),
            'tests' => $results->count(),
            // Attempted (answered) questions, out of questionsTotal.
            'questions' => (int) $mine->sum('total'),
            'questionsTotal' => $questionsTotal,
            'topics' => $topics->all(),
        ];
    }

    /**
     * One test against everyone who sat it: the student's score vs the lowest / average / highest,
     * the score distribution (5 bands), their rank, sections (topics) weakest and strongest, and how
     * many questions they missed. Each other student counts with their first attempt at the test.
     *
     * @return array<string, mixed>
     */
    public function compare(TestAttempt $attempt): array
    {
        $attempt->loadMissing('result', 'test.subject');
        $mine = $attempt->result;
        $toPct = fn ($score, $max) => $max > 0 ? round(max(0, min(100, $score * 100 / $max)), 1) : 0.0;
        $myPct = $toPct($mine->score, $mine->max_score);

        $firstIds = DB::table('test_results')->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('users', 'users.id', '=', 'test_results.user_id')
            ->where('test_attempts.test_id', $attempt->test_id)
            ->where('test_results.user_id', '!=', $attempt->user_id)
            ->where('users.role', User::ROLE_STUDENT)
            ->groupBy('test_results.user_id')
            ->selectRaw('MIN(test_results.id) AS id')
            ->pluck('id');
        $others = DB::table('test_results')->whereIn('id', $firstIds)->get(['score', 'max_score'])->map(fn ($r) => $toPct($r->score, $r->max_score));
        $all = $others->concat([$myPct])->values();

        $bands = [[0, 20], [20, 40], [40, 60], [60, 80], [80, 100]];
        $bandOf = fn (float $p) => min(4, (int) floor($p / 20));
        $distribution = collect($bands)->map(fn ($b, $i) => ['label' => "{$b[0]}–{$b[1]}%", 'count' => $all->filter(fn ($p) => $bandOf($p) === $i)->count()])->all();

        $sections = DB::table('student_answers')
            ->join('questions', 'questions.id', '=', 'student_answers.question_id')
            ->join('subtopics', 'subtopics.id', '=', 'questions.subtopic_id')
            ->join('topics', 'topics.id', '=', 'subtopics.topic_id')
            ->where('student_answers.test_attempt_id', $attempt->id)
            ->groupBy('topics.id', 'topics.name')
            ->selectRaw('topics.id, topics.name, SUM(CASE WHEN student_answers.is_correct = 1 THEN 1 ELSE 0 END) AS correct, COUNT(*) AS total')
            ->get()
            ->map(fn ($s) => ['id' => (string) $s->id, 'name' => $s->name, 'correct' => (int) $s->correct, 'total' => (int) $s->total, 'score' => $s->total ? round($s->correct * 100 / $s->total, 1) : 0.0]);

        $missed = $attempt->answers()->where(fn ($q) => $q->whereNull('selected_label')->orWhere('is_correct', false))->count();
        [$questionStats, $topics] = $this->cohortDetail($attempt, $sections);

        return [
            'attemptId' => $attempt->public_id,
            'title' => $attempt->test->title,
            'subject' => $attempt->test->subject->name,
            'score' => $myPct,
            'correct' => (int) $mine->correct,
            'questions' => (int) ($mine->correct + $mine->incorrect + $mine->unattempted),
            'peers' => [
                'count' => $all->count(),
                'lowest' => (float) $all->min(),
                'average' => round((float) $all->avg(), 1),
                'highest' => (float) $all->max(),
            ],
            'distribution' => $distribution,
            'myBand' => $bandOf($myPct),
            'rank' => ['position' => $others->filter(fn ($p) => $p > $myPct)->count() + 1, 'of' => $all->count()],
            'focus' => $sections->filter(fn ($s) => $s['correct'] < $s['total'])->sortBy('score')->values()->all(),
            'strongest' => $sections->filter(fn ($s) => $s['correct'] > 0)->sortByDesc('score')->values()->all(),
            'missed' => $missed,
            'topics' => $topics,
            'questionStats' => $questionStats,
        ];
    }

    /**
     * The detailed report's cohort figures: for every question in this attempt, how the other students who
     * answered the same question did (right / wrong / blank, as % of them); and for every topic, their accuracy
     * on this attempt's questions of that topic and the matching target for this student (cohort % × the topic's
     * questions). Figures are null when nobody else answered.
     *
     * @param  Collection<int, array{id: string, name: string, correct: int, total: int, score: float}>  $sections
     * @return array{0: array<int, array{id: string, cohort: array{right: float, wrong: float, blank: float, count: int}|null}>, 1: array<int, array<string, mixed>>}
     */
    private function cohortDetail(TestAttempt $attempt, Collection $sections): array
    {
        $mine = DB::table('student_answers')
            ->join('questions', 'questions.id', '=', 'student_answers.question_id')
            ->join('subtopics', 'subtopics.id', '=', 'questions.subtopic_id')
            ->where('student_answers.test_attempt_id', $attempt->id)
            ->orderBy('student_answers.position')
            ->get(['student_answers.question_id', 'subtopics.topic_id']);

        $others = DB::table('student_answers')
            ->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->join('users', 'users.id', '=', 'test_attempts.user_id')
            ->whereIn('student_answers.question_id', $mine->pluck('question_id'))
            ->where('test_attempts.user_id', '!=', $attempt->user_id)
            ->where('test_attempts.status', '!=', TestAttempt::IN_PROGRESS)
            ->where('users.role', User::ROLE_STUDENT)
            ->groupBy('student_answers.question_id')
            ->selectRaw('student_answers.question_id, COUNT(*) AS n, SUM(CASE WHEN student_answers.is_correct = 1 THEN 1 ELSE 0 END) AS right_n, SUM(CASE WHEN student_answers.selected_label IS NULL THEN 1 ELSE 0 END) AS blank_n')
            ->get()
            ->keyBy('question_id');

        $share = fn (int $part, int $of) => round($part * 100 / $of, 1);
        $questionStats = $mine->map(function ($row) use ($others, $share) {
            $o = $others->get($row->question_id);
            $n = (int) ($o->n ?? 0);

            return [
                'id' => (string) $row->question_id,
                'cohort' => $n ? [
                    'right' => $share((int) $o->right_n, $n),
                    'wrong' => $share($n - (int) $o->right_n - (int) $o->blank_n, $n),
                    'blank' => $share((int) $o->blank_n, $n),
                    'count' => $n,
                ] : null,
            ];
        })->values()->all();

        $byTopic = $mine->groupBy('topic_id');
        $topics = $sections->map(function (array $s) use ($byTopic, $others) {
            $answers = $byTopic->get((int) $s['id'], collect())->map(fn ($r) => $others->get($r->question_id))->filter();
            $n = (int) $answers->sum('n');
            $cohort = $n ? round($answers->sum('right_n') * 100 / $n, 1) : null;

            return $s + [
                'cohort' => $cohort,
                'target' => $cohort === null ? null : (int) round($cohort * $s['total'] / 100),
            ];
        })->sortBy('score')->values()->all();

        return [$questionStats, $topics];
    }

    /** The student's submitted tests in the course, oldest first, with their score as a percentage. */
    private function myResults(User $user, string $column, int $courseId): Collection
    {
        return DB::table('test_results')->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->join('subjects', 'subjects.id', '=', 'tests.subject_id')
            ->where('test_results.user_id', $user->id)->where($column, $courseId)
            ->orderBy('test_attempts.submitted_at')->orderBy('test_results.id')
            ->get(['test_attempts.public_id', 'test_attempts.test_id', 'test_attempts.submitted_at', 'tests.mode', 'tests.title', 'subjects.id AS subject_id', 'subjects.name AS subject', 'test_results.score', 'test_results.max_score'])
            ->map(function ($r) {
                $r->pct = $r->max_score > 0 ? round(max(0, min(100, $r->score * 100 / $r->max_score)), 1) : 0.0;
                $r->submitted_at = $r->submitted_at ? Carbon::parse($r->submitted_at)->toIso8601String() : null;

                return $r;
            });
    }

    /**
     * Average score (%) of the other students who took each of these tests.
     *
     * @param  array<int, int>  $testIds
     * @return array<int, float>
     */
    private function cohortAverages(User $user, array $testIds): array
    {
        if (! $testIds) {
            return [];
        }

        return DB::table('test_results')->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->whereIn('test_attempts.test_id', $testIds)->where('test_results.user_id', '!=', $user->id)
            ->groupBy('test_attempts.test_id')
            ->selectRaw('test_attempts.test_id, AVG(CASE WHEN test_results.score < 0 THEN 0 ELSE test_results.score END * 100.0 / NULLIF(test_results.max_score, 0)) AS avg_pct')
            ->pluck('avg_pct', 'test_id')
            ->map(fn ($v) => (float) $v)
            ->all();
    }

    /** Every active student of the course with their average score (%), best first: the leaderboard order. */
    private function board(string $column, int $courseId): Collection
    {
        return DB::table('test_results')->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->join('users', 'users.id', '=', 'test_results.user_id')
            ->where($column, $courseId)
            ->where('users.role', User::ROLE_STUDENT)->where('users.status', '!=', 'suspended')
            ->groupBy('users.id')
            ->selectRaw('users.id AS user_id, COUNT(*) AS tests, AVG(CASE WHEN test_results.score < 0 THEN 0 ELSE test_results.score END * 100.0 / NULLIF(test_results.max_score, 0)) AS avg_pct')
            ->orderByDesc('avg_pct')->orderByDesc('tests')->orderBy('users.id')
            ->get()->values();
    }

    /**
     * The student's accuracy per topic, grouped by subject id.
     *
     * @return Collection<int|string, Collection<int, array{accuracy: float}>>
     */
    private function topics(User $user, string $column, int $courseId): Collection
    {
        return DB::table('student_answers')->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->join('questions', 'questions.id', '=', 'student_answers.question_id')
            ->join('subtopics', 'subtopics.id', '=', 'questions.subtopic_id')
            ->where('test_attempts.user_id', $user->id)->where($column, $courseId)
            ->whereNotNull('student_answers.is_correct')
            ->groupBy('questions.subject_id', 'subtopics.topic_id')
            ->selectRaw('questions.subject_id, subtopics.topic_id, SUM(CASE WHEN student_answers.is_correct = 1 THEN 1 ELSE 0 END) AS correct, COUNT(*) AS total')
            ->get()
            ->groupBy('subject_id')
            ->map(fn (Collection $rows) => $rows->map(fn ($r) => ['accuracy' => $r->total ? $r->correct * 100 / $r->total : 0.0])->values());
    }

    /**
     * One topic across every submitted test of the student: how many of its questions were right,
     * wrong or left blank, and each question (right, wrong or blank) with the student's answer, the
     * correct answer and the explanation (newest test first).
     *
     * @return array{topic: array{id: string, name: string}, subject: array{id: string, name: string}, counts: array{tests: int, total: int, correct: int, wrong: int, unanswered: int}, questions: list<array<string, mixed>>}
     */
    public function topicMistakes(User $user, Topic $topic): array
    {
        $answers = StudentAnswer::query()
            ->whereHas('attempt', fn ($q) => $q->where('user_id', $user->id)->where('status', '!=', 'in_progress'))
            ->whereHas('question', fn ($q) => $q->withTrashed()->where('topic_id', $topic->id))
            ->with(['question.options', 'question.topic', 'attempt.test'])
            ->orderByDesc('test_attempt_id')->orderBy('position')
            ->get();

        $blank = fn (StudentAnswer $a) => $a->selected_label === null;
        $wrong = fn (StudentAnswer $a) => $a->selected_label !== null && ! $a->is_correct;
        $request = request();

        return [
            'topic' => ['id' => (string) $topic->id, 'name' => $topic->name],
            'subject' => ['id' => (string) $topic->subject_id, 'name' => $topic->subject?->name ?? ''],
            'counts' => [
                'tests' => $answers->pluck('test_attempt_id')->unique()->count(),
                'total' => $answers->count(),
                'correct' => $answers->filter(fn (StudentAnswer $a) => (bool) $a->is_correct)->count(),
                'wrong' => $answers->filter($wrong)->count(),
                'unanswered' => $answers->filter($blank)->count(),
            ],
            // Every question, right ones too (the page filters by correct / wrong / unanswered).
            'questions' => $answers->take(500)
                ->map(fn (StudentAnswer $a) => (new ReviewQuestionResource($a))->resolve($request) + [
                    'status' => $blank($a) ? 'unanswered' : ($wrong($a) ? 'wrong' : 'correct'),
                    'attemptId' => $a->attempt->public_id,
                    'testTitle' => $a->attempt->test->title,
                    'date' => $a->attempt->submitted_at?->toIso8601String(),
                ])->values()->all(),
        ];
    }
}
