<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Http\Resources\ResultResource;
use App\Http\Resources\ReviewQuestionResource;
use App\Models\QuestionReport;
use App\Models\TestAttempt;
use App\Services\Scoring\ProgressService;
use App\Services\Testing\AttemptService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ResultController extends Controller
{
    public function __construct(private readonly AttemptService $attempts) {}

    /** GET /results/{attempt} */
    public function show(Request $request, TestAttempt $attempt): JsonResponse
    {
        $attempt = $this->submitted($request, $attempt);

        return $this->ok((new ResultResource($attempt->result))->resolve($request));
    }

    /** GET /results/{attempt}/review — correct answers & explanations, only after submission. */
    public function review(Request $request, TestAttempt $attempt): JsonResponse
    {
        $attempt = $this->submitted($request, $attempt);
        $attempt->load('answers.question.options', 'answers.question.topic');
        $reported = QuestionReport::query()->where('user_id', $request->user()->id)
            ->whereIn('question_id', $attempt->answers->pluck('question_id'))->pluck('question_id')->flip();
        $attempt->answers->each(fn ($a) => $a->question->setAttribute('reported_by_me', $reported->has($a->question_id)));

        return $this->ok(ReviewQuestionResource::collection($attempt->answers)->resolve($request));
    }

    /** GET /results/{attempt}/compare — this test against everyone who sat it. */
    public function compare(Request $request, TestAttempt $attempt, ProgressService $progress): JsonResponse
    {
        return $this->ok($progress->compare($this->submitted($request, $attempt)));
    }

    private function submitted(Request $request, TestAttempt $attempt): TestAttempt
    {
        if ($attempt->user_id !== $request->user()->id) {
            throw new ApiException(404, 'Test attempt not found.', 'not_found');
        }
        $this->attempts->enforceExpiry($attempt);
        $attempt->refresh();
        if ($attempt->isInProgress() || ! $attempt->result) {
            throw new ApiException(409, 'Answers are available only after submission.', 'attempt_in_progress');
        }

        return $attempt;
    }
}
