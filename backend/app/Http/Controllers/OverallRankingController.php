<?php

namespace App\Http\Controllers;

use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Services\Scoring\OverallRankingService;
use App\Services\Scoring\ProgressService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The student's rank in their badge group (Bronze 1, Silver 2 …) of their course. */
class OverallRankingController extends Controller
{
    /**
     * GET /leaderboard/overall?category=class|entrance&ownerId=
     * The course defaults to the one chosen in My Profile.
     */
    public function index(Request $request, OverallRankingService $ranking, ProgressService $progress): JsonResponse
    {
        $user = $request->user();
        $f = $request->validate([
            'category' => ['nullable', 'in:class,entrance', 'required_with:ownerId'],
            'ownerId' => ['nullable', 'integer', 'required_with:category'],
            'level' => ['nullable', 'in:easy,medium,hard'],
        ]);

        if (isset($f['category'], $f['ownerId'])) {
            [$category, $ownerId] = [$f['category'], (int) $f['ownerId']];
        } elseif ($course = $progress->courseFor($user)) {
            [$category, $ownerId] = [$course[0] ? 'class' : 'entrance', (int) $course[1]];
        } else {
            return $this->ok(['selected' => null, 'badges' => false, 'group' => null, 'rows' => [], 'subjects' => [], 'totalRanked' => 0, 'me' => null]);
        }

        $name = $category === 'class'
            ? SchoolClass::query()->whereKey($ownerId)->value('name')
            : EntranceExam::query()->whereKey($ownerId)->value('short_name');
        abort_if($name === null, 404);

        return $this->ok([
            'selected' => ['category' => $category, 'id' => (string) $ownerId, 'name' => $name],
        ] + $ranking->board($category, $ownerId, $user, $f['level'] ?? null));
    }
}
