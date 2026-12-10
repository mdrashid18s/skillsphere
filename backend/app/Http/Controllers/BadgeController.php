<?php

namespace App\Http\Controllers;

use App\Services\Scoring\BadgeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The student's points & badge (dashboard, profile and the celebration banner). */
class BadgeController extends Controller
{
    public function __construct(private readonly BadgeService $badges) {}

    /** GET /badges — total points, current badge, next goal, collection, history and new unlocks. */
    public function show(Request $request): JsonResponse
    {
        return $this->ok($this->badges->summary($request->user()));
    }

    /** POST /badges/seen — the celebration banner was shown. */
    public function seen(Request $request): JsonResponse
    {
        $this->badges->markSeen($request->user());

        return response()->json(null, 204);
    }
}
