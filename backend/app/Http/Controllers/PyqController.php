<?php

namespace App\Http\Controllers;

use App\Models\Board;
use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\User;
use App\Services\Scoring\ProgressService;
use App\Services\Subscriptions\SubscriptionService;
use App\Services\Testing\TestGenerationService;
use App\Services\Testing\TestRules;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Student side: Previous Year Questions (PYQ). One paper per subject per year — subjects are never
 * mixed. A student sees only the course chosen in My Profile (class or entrance exam), not every
 * course they bought. Intermediate & Advance subscribers (and staff) open the papers; Basic and
 * free users see the papers that exist and an upgrade offer.
 */
class PyqController extends Controller
{
    /**
     * GET /pyqs?subjectId=&year= — the course, its subjects with their yearly papers, and (for an
     * unlocked course, when a subject and year are given) that paper's questions with solutions.
     * Staff may pass category & ownerId to look at any course.
     */
    public function index(
        Request $request,
        SubscriptionService $subscriptions,
        ProgressService $progress,
        TestRules $rules,
        TestGenerationService $generator,
    ): JsonResponse {
        $user = $request->user();
        $filter = $request->validate([
            'category' => ['nullable', 'in:class,entrance'],
            'ownerId' => ['nullable', 'integer'],
            'year' => ['nullable', 'integer', 'between:1990,2100'],
            'subjectId' => ['nullable', 'integer'],
        ]);

        $course = $this->courseFor($user, $filter, $progress);
        if (! $course) {
            return $this->ok(['owners' => [], 'selected' => null, 'selectedSubjectId' => null, 'selectedYear' => null, 'testMeta' => null, 'questions' => []]);
        }
        [$isClass, $courseId] = $course;
        $column = $isClass ? 'class_id' : 'entrance_exam_id';

        // Access: an active plan of this course that includes PYQs (Intermediate / Advance).
        $courseSubs = $subscriptions->current($user)->filter(fn ($s) => (int) $s->{$column} === $courseId);
        $unlocked = $user->isStaff() || $courseSubs->contains(fn ($s) => $s->includesPyq());
        $upgradePlan = Plan::query()->where('is_active', true)->where($column, $courseId)->orderBy('price')->get()
            ->first(fn (Plan $p) => $p->includesPyq());

        // Papers: questions per subject and year.
        $counts = Question::query()->where('status', 'active')->where('source', Question::SOURCE_PYQ)->whereNotNull('year')
            ->where($column, $courseId)
            ->selectRaw('subject_id, year, COUNT(*) AS n')->groupBy('subject_id', 'year')->get()
            ->groupBy('subject_id');

        $subjects = Subject::query()->where($column, $courseId)->where('is_active', true)
            ->orderBy('display_order')->orderBy('id')->get()
            ->filter(fn (Subject $s) => $counts->has($s->id))
            ->map(function (Subject $s) use ($counts, $generator) {
                $paper = $generator->pyqPaper($s);
                $years = $counts[$s->id]->sortByDesc('year')->map(fn ($r) => ['year' => (int) $r->year, 'count' => (int) $r->n])->values();

                return [
                    'id' => (string) $s->id,
                    'name' => $s->name,
                    'icon' => $s->icon,
                    'paperQuestions' => $paper['questions'],
                    'paperMinutes' => $paper['minutes'],
                    'total' => $years->sum('count'),
                    'years' => $years->all(),
                ];
            })->values();

        $name = $isClass ? SchoolClass::query()->whereKey($courseId)->value('name') : EntranceExam::query()->whereKey($courseId)->value('short_name');
        $selected = [
            'category' => $isClass ? 'class' : 'entrance',
            'id' => (string) $courseId,
            'name' => $name,
            'total' => $subjects->sum('total'),
            'unlocked' => $unlocked,
            'hasBasicOnly' => ! $unlocked && $courseSubs->isNotEmpty(),
            'upgradePlanId' => $upgradePlan ? (string) $upgradePlan->id : null,
            'subjects' => $subjects->all(),
        ];

        $subject = isset($filter['subjectId']) ? $subjects->firstWhere('id', (string) $filter['subjectId']) : $subjects->first();
        $years = collect($subject['years'] ?? []);
        $year = ($years->firstWhere('year', (int) ($filter['year'] ?? 0)) ?? $years->first())['year'] ?? null;

        $courseRules = $rules->toApi($isClass ? $courseId : null, $isClass ? null : $courseId);
        $board = $isClass ? $this->defaultBoardId($user) : null;

        return $this->ok([
            // Kept for older pages: the one course shown.
            'owners' => [collect($selected)->except('subjects')->all()],
            'selected' => $selected,
            'selectedSubjectId' => $subject['id'] ?? null,
            'selectedYear' => $year,
            'testMeta' => [
                'minQuestions' => TestGenerationService::minPaperQuestions(),
                'marksPerQuestion' => $courseRules['marksPerQuestion'],
                'negativeMarks' => $courseRules['negativeMarks'],
                'screenLock' => $courseRules['screenLock'],
                'maxWarnings' => $courseRules['maxWarnings'],
                'boardId' => $board ? (string) $board : null,
            ],
            // The paper itself only when asked for (opening the PDF) and only when unlocked.
            'questions' => $unlocked && $subject && $year && isset($filter['subjectId'], $filter['year'])
                ? $this->paper((int) $subject['id'], $year, $subject['paperQuestions'])
                : [],
        ]);
    }

    /**
     * The course to show: a student's course chosen in My Profile only; staff may pick any course
     * (default: the first one with PYQs).
     *
     * @return array{0: bool, 1: int}|null [is a class, class or exam id]
     */
    private function courseFor(User $user, array $filter, ProgressService $progress): ?array
    {
        if ($user->isStaff()) {
            if (isset($filter['category'], $filter['ownerId'])) {
                return [$filter['category'] === 'class', (int) $filter['ownerId']];
            }
            $first = Question::query()->where('source', Question::SOURCE_PYQ)->where('status', 'active')
                ->orderByRaw('class_id IS NULL')->orderBy('class_id')->orderBy('entrance_exam_id')->first(['class_id', 'entrance_exam_id']);

            return $first ? [$first->class_id !== null, (int) ($first->class_id ?? $first->entrance_exam_id)] : null;
        }

        $course = $progress->courseFor($user);
        // The profile's course only: not a course taken from the last test when none is chosen.
        $profile = $user->loadMissing('profile')->profile;
        if (! $course || (! $profile?->current_class && ! $profile?->target_exam)) {
            return null;
        }
        // When the profile's course stands in for another (no tests yet), use the profile's own course.
        $course = $course[2] ?? $course;

        return [(bool) $course[0], (int) $course[1]];
    }

    /**
     * One subject's paper of one year, in paper order, with answers and solutions (for the PDF).
     *
     * @return list<array<string, mixed>>
     */
    private function paper(int $subjectId, int $year, int $length): array
    {
        $rows = Question::query()->where('status', 'active')->where('source', Question::SOURCE_PYQ)
            ->where('subject_id', $subjectId)->where('year', $year)
            ->with(['subject:id,name', 'topic:id,name', 'options'])
            ->orderBy('topic_id')->orderBy('id')->limit($length)->get();

        return $rows->values()->map(fn (Question $q, int $i) => [
            'id' => (string) $q->id,
            'number' => $i + 1,
            'year' => (int) $q->year,
            'text' => $q->text,
            'textHtml' => $q->text_html,
            'textHi' => $q->text_hi,
            'imageUrl' => $q->imageUrl(),
            'difficulty' => $q->difficulty,
            'marks' => (int) $q->marks,
            'subjectId' => (string) $q->subject_id,
            'subject' => $q->subject?->name,
            'topic' => $q->topic?->name,
            'options' => $q->options->values()->map(fn ($opt) => [
                'key' => $opt->label,
                'text' => $opt->text,
                'html' => $opt->text_html,
                'textHi' => $opt->text_hi,
                'imageUrl' => $opt->imageUrl(),
            ])->all(),
            'correctOption' => $q->correctLabels(),
            'multiple' => $q->isMultipleCorrect(),
            'explanation' => $q->explanation,
            'explanationHtml' => $q->explanation_html,
            'explanationHi' => $q->explanation_hi,
        ])->all();
    }

    private function defaultBoardId(User $user): ?int
    {
        $boardName = trim((string) ($user->loadMissing('profile')->profile?->board ?? ''));
        if ($boardName !== '') {
            $id = Board::query()->whereRaw('LOWER(name) = ?', [strtolower($boardName)])->value('id');
            if ($id) {
                return (int) $id;
            }
        }
        $first = Board::query()->orderBy('id')->value('id');

        return $first ? (int) $first : null;
    }
}
