<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\QuestionReport;
use App\Models\SchoolClass;
use App\Models\StudentAnswer;
use App\Models\TestAttempt;
use App\Models\User;
use App\Services\Scoring\BadgeService;
use App\Services\Scoring\OverallRankingService;
use App\Services\Scoring\ProgressService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Student extras: revise past mistakes, the leaderboard and reporting a wrong question. */
class PracticeController extends Controller
{
    /**
     * GET /mistakes?subjectId=
     * Questions the student got wrong in submitted tests (latest answer per question), with the
     * correct answer and explanation, to revise and re-try.
     */
    public function mistakes(Request $request): JsonResponse
    {
        $user = $request->user();
        $subjectId = $request->integer('subjectId') ?: null;

        $base = StudentAnswer::query()
            ->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->join('questions', 'questions.id', '=', 'student_answers.question_id')
            ->where('test_attempts.user_id', $user->id)
            ->where('test_attempts.status', '!=', TestAttempt::IN_PROGRESS)
            ->where('student_answers.is_correct', false)
            ->whereNotNull('student_answers.selected_label');

        $subjects = (clone $base)->join('subjects', 'subjects.id', '=', 'questions.subject_id')
            ->selectRaw('subjects.id, subjects.name, COUNT(DISTINCT student_answers.question_id) AS total')
            ->groupBy('subjects.id', 'subjects.name')->orderBy('subjects.name')->get()
            ->map(fn ($r) => ['id' => (string) $r->id, 'name' => $r->name, 'total' => (int) $r->total])->all();

        $answers = (clone $base)
            ->when($subjectId, fn ($q) => $q->where('questions.subject_id', $subjectId))
            ->orderByDesc('student_answers.answered_at')->orderByDesc('student_answers.id')
            ->select('student_answers.*')->limit(600)->get()
            ->unique('question_id')->take(200)->values();

        $answers->load('question.options', 'question.subject', 'question.topic');

        $items = $answers->filter(fn (StudentAnswer $a) => $a->question !== null)->map(fn (StudentAnswer $a) => [
            'questionId' => (string) $a->question_id,
            'text' => $a->question->text,
            'textHtml' => $a->question->text_html,
            'textHi' => $a->question->text_hi,
            'imageUrl' => $a->question->imageUrl(),
            // Canonical order A, B, C… here (not the shuffled order of the attempt).
            'options' => $a->question->options->map(fn ($o) => ['key' => $o->label, 'text' => $o->text, 'html' => $o->text_html, 'textHi' => $o->text_hi, 'imageUrl' => $o->imageUrl()])->values()->all(),
            'selected' => $a->selected_label,
            'correctOption' => $a->question->correctLabels(),
            'multiple' => $a->question->isMultipleCorrect(),
            'explanation' => $a->question->explanation,
            'explanationHtml' => $a->question->explanation_html,
            'explanationHi' => $a->question->explanation_hi,
            'subject' => $a->question->subject?->name,
            'topic' => $a->question->topic?->name,
            'difficulty' => $a->question->difficulty,
            'answeredAt' => $a->answered_at?->toIso8601String(),
        ])->values()->all();

        return $this->ok(['subjects' => $subjects, 'items' => $items]);
    }

    /**
     * GET /leaderboard?category=class|entrance&ownerId=&period=30|all
     * Ranking by average score (%) in the chosen class / exam; ties go to the student with more tests.
     */
    public function leaderboard(Request $request): JsonResponse
    {
        $user = $request->user();
        $f = $request->validate([
            'category' => ['nullable', 'in:class,entrance'],
            'ownerId' => ['nullable', 'integer'],
            'period' => ['nullable', 'in:7,30,all'],
        ]);
        $period = $f['period'] ?? '30';

        $owners = $this->leaderboardOwners($user);
        // Default: the course chosen in My Profile (the same one the Performance rank uses).
        $profileCourse = app(ProgressService::class)->courseFor($user);
        $chosen = match (true) {
            isset($f['category'], $f['ownerId']) => ['category' => $f['category'], 'id' => (string) $f['ownerId'], 'name' => $this->ownerName($f['category'], (int) $f['ownerId'])],
            $profileCourse !== null => ['category' => $profileCourse[0] ? 'class' : 'entrance', 'id' => (string) $profileCourse[1], 'name' => $this->ownerName($profileCourse[0] ? 'class' : 'entrance', $profileCourse[1])],
            default => $owners->first(),
        };

        if (! $chosen || $chosen['name'] === null) {
            return $this->ok(['owners' => $owners->all(), 'selected' => null, 'period' => $period, 'rows' => [], 'me' => null, 'totalStudents' => 0]);
        }

        $column = $chosen['category'] === 'class' ? 'tests.class_id' : 'tests.entrance_exam_id';
        $rows = DB::table('test_results')
            ->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->join('users', 'users.id', '=', 'test_results.user_id')
            ->leftJoin('profiles', 'profiles.user_id', '=', 'users.id')
            ->where($column, $chosen['id'])
            ->where('users.role', User::ROLE_STUDENT)->where('users.status', '!=', 'suspended')
            ->when($period !== 'all', fn ($q) => $q->where('test_attempts.submitted_at', '>=', now()->subDays((int) $period)))
            ->groupBy('users.id', 'users.name', 'profiles.city', 'users.total_points')
            // A negative total (negative marking) counts as 0%, the same as on the Performance page.
            ->selectRaw('users.id AS user_id, users.name, profiles.city, users.total_points, COUNT(*) AS tests, AVG(CASE WHEN test_results.score < 0 THEN 0 ELSE test_results.score END * 100.0 / NULLIF(test_results.max_score, 0)) AS avg_pct, MAX(CASE WHEN test_results.score < 0 THEN 0 ELSE test_results.score END * 100.0 / NULLIF(test_results.max_score, 0)) AS best_pct, AVG(test_results.accuracy) AS accuracy')
            ->orderByDesc('avg_pct')->orderByDesc('tests')->orderBy('users.id')
            ->get();

        $badges = app(BadgeService::class);
        // Points & badges show only on the leaderboards of classes / exams that earn points (admin: Points & Badges).
        $withBadges = $badges->showsOnLeaderboard($chosen['category'], (int) $chosen['id']);
        $levels = $withBadges ? $badges->levels() : [];
        $ranked = $rows->values()->map(fn ($r, $i) => [
            'rank' => $i + 1,
            'name' => OverallRankingService::displayName($r->name),
            'city' => $r->city,
            'points' => $withBadges ? (int) $r->total_points : null,
            'badge' => $withBadges ? $badges->brief((int) $r->total_points, $levels) : null,
            'tests' => (int) $r->tests,
            'avgScore' => round((float) $r->avg_pct, 1),
            'bestScore' => round((float) $r->best_pct, 1),
            'accuracy' => round((float) $r->accuracy, 1),
            'isMe' => (int) $r->user_id === $user->id,
        ]);

        return $this->ok([
            'owners' => $owners->all(),
            'selected' => $chosen,
            'period' => $period,
            'rows' => $ranked->take(50)->all(),
            'me' => $ranked->firstWhere('isMe', true),
            'totalStudents' => $ranked->count(),
        ]);
    }

    /** POST /questions/{question}/report { reason, message? } — only for questions the student was given. */
    public function report(Request $request, Question $question): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'reason' => ['required', Rule::in(QuestionReport::REASONS)],
            'message' => ['nullable', 'string', 'max:500'],
        ]);

        $attemptId = StudentAnswer::query()->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->where('test_attempts.user_id', $user->id)->where('student_answers.question_id', $question->id)
            ->orderByDesc('test_attempts.id')->value('test_attempts.id');
        if (! $attemptId) {
            throw new ApiException(404, 'Question not found.', 'not_found');
        }

        QuestionReport::query()->updateOrCreate(
            ['question_id' => $question->id, 'user_id' => $user->id],
            ['attempt_id' => $attemptId, 'reason' => $data['reason'], 'message' => $data['message'] ?? null, 'status' => 'open', 'resolved_by' => null, 'resolved_at' => null],
        );

        return $this->ok(['reported' => true], 201);
    }

    /** Classes / exams the student has taken tests in, most recent first. @return Collection<int, array{category: string, id: string, name: string|null}> */
    private function leaderboardOwners(User $user): Collection
    {
        return DB::table('test_attempts')->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->leftJoin('classes', 'classes.id', '=', 'tests.class_id')
            ->leftJoin('entrance_exams', 'entrance_exams.id', '=', 'tests.entrance_exam_id')
            ->where('test_attempts.user_id', $user->id)
            ->groupBy('tests.class_id', 'tests.entrance_exam_id', 'classes.name', 'entrance_exams.short_name')
            ->selectRaw('tests.class_id, tests.entrance_exam_id, classes.name AS class_name, entrance_exams.short_name AS exam_name, MAX(test_attempts.id) AS last_id')
            ->orderByDesc('last_id')->get()
            ->map(fn ($r) => $r->class_id
                ? ['category' => 'class', 'id' => (string) $r->class_id, 'name' => $r->class_name]
                : ['category' => 'entrance', 'id' => (string) $r->entrance_exam_id, 'name' => $r->exam_name]);
    }

    private function ownerName(string $category, int $id): ?string
    {
        return $category === 'class' ? SchoolClass::query()->whereKey($id)->value('name') : EntranceExam::query()->whereKey($id)->value('short_name');
    }
}
