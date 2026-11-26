<?php

namespace App\Http\Controllers;

use App\Services\Authentication\ReferralService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReferralController extends Controller
{
    /** GET /referrals — the student's invite code, share link and friends who joined. */
    public function show(Request $request, ReferralService $referrals): JsonResponse
    {
        return $this->ok($referrals->summary($request->user()));
    }
}
