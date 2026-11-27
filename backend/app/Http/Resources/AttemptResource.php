<?php

namespace App\Http\Resources;

use App\Models\StudentAnswer;
use App\Models\Subscription;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Services\Subscriptions\SubscriptionService;
use App\Services\Testing\AttemptService;
use App\Services\Testing\TestRules;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * TestAttempt (frontend/types/test.ts).
 * SECURITY: never includes the correct option or explanation. Options are emitted in the
 * attempt's shuffled order and relabelled A–D, so stored labels do not leak either.
 *
 * @property TestAttempt $resource
 */
class AttemptResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $a = $this->resource->loadMissing(['test.schoolClass', 'test.board', 'test.entranceExam', 'test.subject', 'test.topic', 'test.subtopic', 'answers.question.options', 'answers.question.subtopic.topic']);

        return [
            'id' => $a->public_id,
            'title' => $a->test->title,
            'selection' => self::selection($a->test),
            'labels' => self::labels($a->test),
            'status' => $a->status,
            'totalQuestions' => $a->answers->count(),
            'durationMinutes' => $a->test->duration_minutes,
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
                'text' => $s->question->text,
                'textHi' => $s->question->text_hi,
                'imageUrl' => $s->question->imageUrl(),
                'options' => collect($s->option_order)->values()->map(fn ($stored, $i) => [
                    'key' => ['A', 'B', 'C', 'D'][$i],
                    'text' => $s->question->options->firstWhere('label', $stored)?->text,
                    'textHi' => $s->question->options->firstWhere('label', $stored)?->text_hi,
                ])->all(),
                'marks' => $s->question->marks,
                'topic' => $s->question->subtopic->topic->name,
                'subtopic' => $s->question->subtopic->name,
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
            'set' => $t->paper_set ? (string) $t->paper_set : null,
            // A whole-subject paper: its anchor topic is not a choice the student made.
            'topicId' => self::isTopicTest($t) ? (string) $t->topic_id : null,
            'subtopicId' => self::isTopicTest($t) ? (string) $t->subtopic_id : null,
        ]);
    }

    public static function labels(Test $t): array
    {
        $t->loadMissing(['schoolClass', 'board', 'entranceExam', 'subject', 'topic', 'subtopic']);

        return array_filter([
            'category' => $t->class_id ? 'Class-wise' : 'Entrance Exam',
            'class' => $t->schoolClass?->name,
            'board' => $t->board?->name,
            'exam' => $t->entranceExam?->short_name,
            'subject' => $t->subject->name,
            'mode' => match ($t->mode) {
                Test::MODE_MOCK => 'Full mock test',
                Test::MODE_PATTERN => 'Exam-pattern paper',
                Test::MODE_PAPER => "Practice paper · Set {$t->paper_set}",
                default => null,
            },
            'topic' => self::isTopicTest($t) ? $t->topic->name : null,
            'subtopic' => self::isTopicTest($t) ? $t->subtopic->name : null,
        ]);
    }

    public static function isTopicTest(Test $t): bool
    {
        return ($t->mode ?? Test::MODE_TOPIC) === Test::MODE_TOPIC;
    }
}
