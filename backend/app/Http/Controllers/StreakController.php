<?php

namespace App\Http\Controllers;

use App\Services\Scoring\StreakService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StreakController extends Controller
{
    /** GET /streak — the student's current streak, its deadline and their longest streak. */
    public function show(Request $request, StreakService $streaks): JsonResponse
    {
        return $this->ok($streaks->forUser($request->user()));
    }
}
