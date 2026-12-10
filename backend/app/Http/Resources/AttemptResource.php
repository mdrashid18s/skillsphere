<?php

namespace App\Http\Resources;

use App\Models\Question;
use App\Models\QuestionReport;
use App\Models\StudentAnswer;
use App\Models\Subscription;
use App\Models\Subtopic;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Models\Topic;
use App\Services\Subscriptions\SubscriptionService;
use App\Services\Testing\AttemptService;
use App\Services\Testing\TestRules;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * TestAttempt (frontend/types/test.ts).
 * SECURITY: never includes the correct option or explanation. Options are emitted in the
 * attempt's shuffled order and relabelled A, B, C…, so stored labels do not leak either.
 *
 * @property TestAttempt $resource
 */
class AttemptResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $a = $this->resource->loadMissing(['test.schoolClass', 'test.board', 'test.entranceExam', 'test.subject', 'test.topic', 'answers.question.options', 'answers.question.topic']);
        $snap = $a->test_snapshot ?? [];
        // Questions of this test the student has already reported (the test screen shows them as reported).
        $reported = QuestionReport::query()->where('user_id', $a->user_id)
            ->whereIn('question_id', $a->answers->pluck('question_id'))->pluck('question_id')->flip();

        return [
            'id' => $a->public_id,
            'testId' => (string) $a->test_id,
            'isAdminManaged' => (bool) $a->test->is_admin_managed,
            'level' => $a->test_level ?? $a->test->level,
            'title' => (string) ($snap['title'] ?? $a->test->title),
            'selection' => self::selection($a->test),
            'labels' => self::labels($a->test),
            'status' => $a->status,
            'totalQuestions' => $a->answers->count(),
            'durationMinutes' => (int) ($snap['duration_minutes'] ?? $a->test->duration_minutes),
            'startedAt' => $a->started_at->toIso8601String(),
            'expiresAt' => $a->expires_at->toIso8601String(),
            'serverNow' => now()->toIso8601String(),
            'focusLosses' => (int) $a->focus_losses,
            // Screen lock for this course (set by the super admin): full screen + tab check, and warnings before auto-submit.
            'integrity' => (function () use ($a) {
                $i = app(TestRules::class)->integrity($a->test->class_id, $a->test->entrance_exam_id);

                return ['screenLock' => $i['screen_lock'], 'maxWarnings' => $i['max_warnings']];
            })(),
            'otherDevice' => $request->user() ? AttemptService::onOtherDevice($a, $request->user()) : false,
            'access' => self::access($a),
            'questions' => $a->answers->map(fn (StudentAnswer $s) => [
                'id' => (string) $s->question_id,
                'number' => $s->position,
                'reported' => $reported->has($s->question_id),
                // Multiple correct: the student ticks every right option (the answer is never sent).
                'multiple' => $s->question->isMultipleCorrect(),
                'text' => $s->question->text,
                'textHtml' => $s->question->text_html,
                'textHi' => $s->question->text_hi,
                'imageUrl' => $s->question->imageUrl(),
                'options' => collect($s->option_order)->values()->map(fn ($stored, $i) => [
                    'key' => Question::OPTION_LABELS[$i],
                    'text' => $s->question->options->firstWhere('label', $stored)?->text,
                    'html' => $s->question->options->firstWhere('label', $stored)?->text_html,
                    'textHi' => $s->question->options->firstWhere('label', $stored)?->text_hi,
                    'imageUrl' => $s->question->options->firstWhere('label', $stored)?->imageUrl(),
                ])->all(),
                'marks' => $s->question->marks,
                'topic' => $s->question->topic->name,
                'difficulty' => $s->question->difficulty,
            ])->all(),
            'answers' => $a->answers->map(fn (StudentAnswer $s) => [
                'questionId' => (string) $s->question_id,
                'selected' => $s->displayKeyFor($s->selected_label),
                'markedForReview' => $s->marked_for_review,
                'visited' => $s->visited,
                'timeSpent' => $s->time_spent,
            ])->all(),
        ];
    }

    /**
     * What paid for this test and what is left after it: a free test ("4 free tests left") or one
     * test of a package ("119 of 120 NEET tests left").
     *
     * @return array{paidWith: string, freeTestLimit: int, freeRemaining: int, packageName: ?string, packageTestsLeft: ?int, packageTestCount: ?int}
     */
    public static function access(TestAttempt $a): array
    {
        $subscriptions = app(SubscriptionService::class);
        $limit = $subscriptions->freeTestLimitFor($a->user);
        $track = $subscriptions->freeTrack($a->user);
        $used = $track ? $subscriptions->testsStarted($a->user)[$track] : 0;
        $package = $a->subscription_id ? Subscription::query()->withCount('attempts')->find($a->subscription_id) : null;

        return [
            'paidWith' => $package ? 'package' : 'free',
            'freeTestLimit' => $limit,
            'freeRemaining' => max(0, $limit - $used),
            'packageName' => $package?->plan_name,
            'packageTestsLeft' => $package?->testsLeft(),
            'packageTestCount' => $package?->test_count,
        ];
    }

    public static function selection(Test $t): array
    {
        return array_filter([
            'category' => $t->class_id ? 'class' : 'entrance',
            'classId' => $t->class_id ? (string) $t->class_id : null,
            'boardId' => $t->board_id ? (string) $t->board_id : null,
            'examId' => $t->entrance_exam_id ? (string) $t->entrance_exam_id : null,
            'subjectId' => (string) $t->subject_id,
            'mode' => $t->mode ?? Test::MODE_TOPIC,
            'publishedTestId' => $t->is_admin_managed ? (string) $t->id : null,
            'year' => $t->pyq_year ? (string) $t->pyq_year : null,
            'set' => $t->paper_set ? (string) $t->paper_set : null,
            // A whole-subject paper or a practice test: its anchor topic is not a choice the student made.
            'topicId' => self::isTopicTest($t) ? (string) $t->topic_id : null,
        ]);
    }

    public static function labels(Test $t): array
    {
        $t->loadMissing(['schoolClass', 'board', 'entranceExam', 'subject', 'topic']);

        return array_filter([
            'category' => $t->class_id ? 'Class-wise' : ($t->entrance_exam_id ? 'Entrance Exam' : 'All Courses'),
            'class' => $t->schoolClass?->name,
            'board' => $t->board?->name,
            'exam' => $t->entranceExam?->short_name,
            'subject' => $t->subject?->name ?? 'General',
            'mode' => match ($t->mode) {
                Test::MODE_PRACTICE => 'Practice test',
                Test::MODE_PYQ => $t->pyq_year ? "PYQ ({$t->pyq_year})" : 'PYQ (All Years)',
                Test::MODE_MOCK => 'Full mock test',
                Test::MODE_PATTERN => 'Exam-pattern paper',
                Test::MODE_PAPER => "Practice paper · Set {$t->paper_set}",
                Test::MODE_CENTRALIZED => $t->isFree() ? 'Free Test' : 'Plan Test',
                default => 'Topic test',
            },
            'year' => $t->pyq_year ? (string) $t->pyq_year : null,
            'topic' => self::isTopicTest($t) ? $t->topic->name : ($t->mode === Test::MODE_PRACTICE ? self::practiceScope($t) : null),
        ]);
    }

    /** A practice test: "Full subject" (older ones with only some topics: "3 topics"). */
    private static function practiceScope(Test $t): string
    {
        $topics = Subtopic::query()->whereIn('id', (array) $t->scope)->distinct()->count('topic_id');
        $all = Topic::query()->where('subject_id', $t->subject_id)->count();

        return $topics >= $all ? 'Full subject' : $topics.' '.($topics === 1 ? 'topic' : 'topics');
    }

    public static function isTopicTest(Test $t): bool
    {
        return ($t->mode ?? Test::MODE_TOPIC) === Test::MODE_TOPIC;
    }
}
