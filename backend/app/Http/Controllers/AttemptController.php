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

    /** GET /tests/config */
    public function config(TestRules $rules): JsonResponse
    {
        return $this->ok($rules->toApi());
    }

    /** GET /tests/modes?subject_id= — what the full mock test and the PYQ papers of a subject look like. */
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
        ));
    }

    /** POST /attempts/{attempt}/submit */
    public function submit(Request $request, TestAttempt $attempt): JsonResponse
    {
        $this->authorizeOwner($request, $attempt);
        $this->attempts->assertSameDevice($attempt, $request->user());

        return $this->ok((new ResultResource($this->attempts->submit($attempt)))->resolve($request));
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
