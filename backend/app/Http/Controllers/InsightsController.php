<?php

namespace App\Http\Controllers;

use App\Models\Subject;
use App\Models\Topic;
use App\Services\Scoring\InsightsService;
use App\Services\Scoring\ProgressService;
use App\Services\Testing\AttemptService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InsightsController extends Controller
{
    public function __construct(private readonly InsightsService $insights, private readonly AttemptService $attempts) {}

    /** GET /dashboard */
    public function dashboard(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $this->insights->dashboard($user);
        $course = app(ProgressService::class)->courseFor($user);
        $done = array_filter($this->attempts->history($user, 20, $course), fn ($a) => $a['status'] !== 'in_progress');
        // The dashboard card shows 5 at a time and scrolls for the rest.
        $data['recentResults'] = array_values(array_slice($done, 0, 20));

        return $this->ok($data);
    }

    /** GET /skill-score */
    public function skill(Request $request): JsonResponse
    {
        return $this->ok($this->insights->skill($request->user()));
    }

    /** GET /progress — overall, rank, focus area, subjects and every test against the class average. */
    public function progress(Request $request, ProgressService $progress): JsonResponse
    {
        return $this->ok($progress->for($request->user()));
    }

    /** GET /progress/subjects/{subject} — one subject's topics by band, against the class average. */
    public function progressSubject(Request $request, ProgressService $progress, Subject $subject): JsonResponse
    {
        return $this->ok($progress->subject($request->user(), $subject));
    }

    /** GET /progress/topics/{topic}/mistakes — one topic's wrong and unanswered questions from all the student's tests. */
    public function topicMistakes(Request $request, ProgressService $progress, Topic $topic): JsonResponse
    {
        return $this->ok($progress->topicMistakes($request->user(), $topic));
    }
}
