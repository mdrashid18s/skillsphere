<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Models\Question;
use App\Models\QuestionBookmark;
use App\Models\StudentAnswer;
use App\Models\TestAttempt;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Saved questions. A student can save any question they were given (also during a test); the
 * answer and explanation are shown only once a test containing it has been submitted.
 */
class BookmarkController extends Controller
{
    /** GET /bookmarks?subjectId= */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $subjectId = $request->integer('subjectId') ?: null;

        $bookmarks = QuestionBookmark::query()->where('user_id', $user->id)
            ->with(['question' => fn ($q) => $q->withTrashed()->with('options', 'subject', 'subtopic.topic')])
            ->latest('id')->limit(500)->get()
            ->filter(fn (QuestionBookmark $b) => $b->question !== null);

        $revealed = $this->submittedQuestionIds($user, $bookmarks->pluck('question_id')->all());
        $lastAnswer = StudentAnswer::query()->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->where('test_attempts.user_id', $user->id)->where('test_attempts.status', '!=', TestAttempt::IN_PROGRESS)
            ->whereIn('student_answers.question_id', $bookmarks->pluck('question_id'))
            ->orderBy('student_answers.id')->pluck('student_answers.selected_label', 'student_answers.question_id');

        $subjects = $bookmarks->groupBy(fn (QuestionBookmark $b) => $b->question->subject_id)
            ->map(fn ($g) => ['id' => (string) $g->first()->question->subject_id, 'name' => $g->first()->question->subject?->name, 'total' => $g->count()])
            ->sortBy('name')->values()->all();

        $items = $bookmarks
            ->when($subjectId, fn ($c) => $c->filter(fn (QuestionBookmark $b) => $b->question->subject_id === $subjectId))
            ->map(function (QuestionBookmark $b) use ($revealed, $lastAnswer) {
                $q = $b->question;
                $show = isset($revealed[$q->id]);

                return [
                    'questionId' => (string) $q->id,
                    'savedAt' => $b->created_at->toIso8601String(),
                    'note' => $b->note,
                    'text' => $q->text,
                    'textHi' => $q->text_hi,
                    'imageUrl' => $q->imageUrl(),
                    'options' => $q->options->map(fn ($o) => ['key' => $o->label, 'text' => $o->text, 'textHi' => $o->text_hi])->values()->all(),
                    'revealed' => $show,
                    'selected' => $show ? ($lastAnswer[$q->id] ?? null) : null,
                    'correctOption' => $show ? $q->correctLabel() : null,
                    'explanation' => $show ? $q->explanation : null,
                    'explanationHi' => $show ? $q->explanation_hi : null,
                    'subject' => $q->subject?->name,
                    'topic' => $q->subtopic?->topic?->name,
                    'subtopic' => $q->subtopic?->name,
                    'difficulty' => $q->difficulty,
                ];
            })->values()->all();

        return $this->ok(['subjects' => $subjects, 'items' => $items]);
    }

    /** GET /bookmarks/ids — ids of every saved question (to show the saved state in tests and reviews). */
    public function ids(Request $request): JsonResponse
    {
        return $this->ok(QuestionBookmark::query()->where('user_id', $request->user()->id)->pluck('question_id')->map(fn ($id) => (string) $id)->all());
    }

    /** POST /bookmarks/{question} { note? } — save (or update the note of) a question the student was given. */
    public function store(Request $request, Question $question): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate(['note' => ['nullable', 'string', 'max:500']]);

        $given = StudentAnswer::query()->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->where('test_attempts.user_id', $user->id)->where('student_answers.question_id', $question->id)->exists();
        if (! $given) {
            throw new ApiException(404, 'Question not found.', 'not_found');
        }

        QuestionBookmark::query()->updateOrCreate(['user_id' => $user->id, 'question_id' => $question->id], ['note' => $data['note'] ?? null]);

        return $this->ok(['saved' => true], 201);
    }

    /** DELETE /bookmarks/{question} */
    public function destroy(Request $request, int $question): JsonResponse
    {
        QuestionBookmark::query()->where('user_id', $request->user()->id)->where('question_id', $question)->delete();

        return $this->ok(['saved' => false]);
    }

    /** @return array<int, true> question ids that appeared in one of the student's submitted tests */
    private function submittedQuestionIds(User $user, array $questionIds): array
    {
        return StudentAnswer::query()->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->where('test_attempts.user_id', $user->id)->where('test_attempts.status', '!=', TestAttempt::IN_PROGRESS)
            ->whereIn('student_answers.question_id', $questionIds)
            ->distinct()->pluck('student_answers.question_id')->flip()->map(fn () => true)->all();
    }
}
