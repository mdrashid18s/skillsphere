<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Http\Requests\Testing\SaveAnswerRequest;
use App\Http\Requests\Testing\StartAttemptRequest;
use App\Http\Resources\AttemptResource;
use App\Http\Resources\ResultResource;
use App\Models\Subject;
use App\Models\TestAttempt;
use App\Services\Testing\AttemptService;
use App\Services\Testing\TestGenerationService;
use App\Services\Testing\TestRules;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttemptController extends Controller
{
    public function __construct(private readonly AttemptService $attempts) {}

    /** GET /tests/config?class_id=|exam_id= — the rules for that course (global rules when neither is given). */
    public function config(Request $request, TestRules $rules): JsonResponse
    {
        return $this->ok($rules->toApi($request->integer('class_id') ?: null, $request->integer('exam_id') ?: null));
    }

    /** GET /tests/modes?subject_id= — what the full mock test, exam-pattern paper and practice papers of a subject look like. */
    public function modes(Request $request, TestGenerationService $generator): JsonResponse
    {
        $subject = Subject::query()->where('is_active', true)->findOrFail($request->integer('subject_id'));

        return $this->ok($generator->modesFor($subject));
    }

    /** GET /attempts */
    public function index(Request $request): JsonResponse
    {
        return $this->ok($this->attempts->history($request->user()));
    }

    /** GET /attempts/active */
    public function active(Request $request): JsonResponse
    {
        $a = $this->attempts->active($request->user());

        return $this->ok($a ? (new AttemptResource($a))->resolve($request) : null);
    }

    /** POST /attempts */
    public function store(StartAttemptRequest $request): JsonResponse
    {
        $attempt = $this->attempts->start($request->user(), $request->selection());

        return $this->ok((new AttemptResource($attempt))->resolve($request), 201);
    }

    /** GET /attempts/{attempt} — also used to restore state after a refresh. */
    public function show(Request $request, TestAttempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $this->attempts->enforceExpiry($attempt);
        $this->attempts->markSeen($attempt);

        return $this->ok((new AttemptResource($attempt->fresh()))->resolve($request));
    }

    /** PUT /attempts/{attempt}/answers/{question} — idempotent autosave. */
    public function saveAnswer(SaveAnswerRequest $request, TestAttempt $attempt, int $question): JsonResponse
    {
        $this->attempts->assertSameDevice($attempt, $request->user());

        return $this->ok($this->attempts->saveAnswer(
            $attempt,
            $question,
            $request->input('selected_option'),
            $request->boolean('marked_for_review'),
            $request->integer('time_spent'),
            $request->date('answered_at'),
        ));
    }

    /** POST /attempts/{attempt}/submit { reason?: "left_window" } — reason: the student left the test screen. */
    public function submit(Request $request, TestAttempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $this->attempts->assertSameDevice($attempt, $request->user());
        $reason = $request->validate(['reason' => ['nullable', 'in:'.TestAttempt::REASON_LEFT_WINDOW]])['reason'] ?? null;
        $leftWindow = $reason === TestAttempt::REASON_LEFT_WINDOW;

        return $this->ok((new ResultResource($this->attempts->submit($attempt, $leftWindow, $leftWindow)))->resolve($request));
    }

    /** POST /attempts/{attempt}/continue-here — move a running test to this device. */
    public function continueHere(Request $request, TestAttempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $this->attempts->continueHere($attempt, $request->user());

        return $this->ok((new AttemptResource($attempt->fresh()))->resolve($request));
    }

    /** POST /attempts/{attempt}/focus-lost — the student switched tab/app or left full screen. */
    public function focusLost(Request $request, TestAttempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);

        return $this->ok(['focusLosses' => $this->attempts->recordFocusLoss($attempt)]);
    }

    private function authorizeOwner(Request $request, TestAttempt $attempt): void
    {
        if ($attempt->user_id !== $request->user()->id) {
            // 404 rather than 403 so attempt ids can't be probed.
            throw new ApiException(404, 'Test attempt not found.', 'not_found');
        }
    }
}
