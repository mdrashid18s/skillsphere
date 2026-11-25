<?php

namespace App\Http\Controllers;

use App\Services\Scoring\InsightsService;
use App\Services\Testing\AttemptService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InsightsController extends Controller
{
    public function __construct(private readonly InsightsService $insights, private readonly AttemptService $attempts) {}

    /** GET /dashboard */
    public function dashboard(Request $request): JsonResponse
    {
        $data = $this->insights->dashboard($request->user());
        $done = array_filter($this->attempts->history($request->user(), 20), fn ($a) => $a['status'] !== 'in_progress');
        $data['recentResults'] = array_values(array_slice($done, 0, 5));

        return $this->ok($data);
    }

    /** GET /skill-score */
    public function skill(Request $request): JsonResponse
    {
        return $this->ok($this->insights->skill($request->user()));
    }
}
