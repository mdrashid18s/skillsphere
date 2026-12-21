<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Http\Resources\AttemptResource;
use App\Models\Test;
use App\Services\Testing\AttemptService;
use App\Services\Testing\CentralizedTestService;
use App\Support\Section;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Student-facing endpoints for centralized Admin-published Free & Paid Plan tests.
 */
class PublishedTestController extends Controller
{
    public function __construct(
        private readonly CentralizedTestService $centralized,
        private readonly AttemptService $attempts,
    ) {}

    /** GET /published-tests — student's Free & Paid curated tests with availability and status. */
    public function index(Request $request): JsonResponse
    {
        return $this->ok($this->centralized->catalogForStudent($request->user()));
    }

    /** GET /published-tests/{test} — instructions & status for one published test (never leaks questions/answers). */
    public function show(Request $request, Test $test): JsonResponse
    {
        if (! $test->is_admin_managed || ! $test->isPublished()) {
            throw new ApiException(404, 'Test not found.', 'not_found');
        }

        $catalog = $this->centralized->catalogForStudent($request->user());
        $all = array_merge($catalog['freeTests'], $catalog['paidTests']);
        $found = collect($all)->firstWhere('id', (string) $test->id);

        if (! $found) {
            throw new ApiException(404, 'Test not available for your account.', 'not_found');
        }

        return $this->ok($found);
    }

    /** POST /published-tests/{test}/start — start or reject based on published status, plan subscription & attempt limit. */
    public function start(Request $request, Test $test): JsonResponse
    {
        Section::ensureAllows($request->user(), $test->class_id !== null);
        $attempt = $this->attempts->startCurated($request->user(), $test);

        return $this->ok((new AttemptResource($attempt))->resolve($request), 201);
    }

    /** GET /published-tests/{test}/leaderboard — test-wise rankings across free & paid participants of this exact test. */
    public function leaderboard(Request $request, Test $test): JsonResponse
    {
        if (! $test->is_admin_managed || ! $test->isPublished()) {
            throw new ApiException(404, 'Test leaderboard not available.', 'not_found');
        }

        return $this->ok($this->centralized->leaderboard($test, $request->user()));
    }
}
