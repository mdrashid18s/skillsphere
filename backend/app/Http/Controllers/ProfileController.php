<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProfileUpdateRequest;
use App\Http\Resources\SessionResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class ProfileController extends Controller
{
    /** PATCH /profile */
    public function update(ProfileUpdateRequest $request): JsonResponse
    {
        $user = $request->user();
        $v = $request->validated();

        DB::transaction(function () use ($user, $v) {
            $user->fill(array_intersect_key($v, array_flip(['name', 'mobile'])))->save();
            $map = ['currentClass' => 'current_class', 'board' => 'board', 'targetExam' => 'target_exam', 'city' => 'city', 'dateOfBirth' => 'date_of_birth', 'notifyResults' => 'notify_results', 'notifyWeekly' => 'notify_weekly'];
            $profile = [];
            foreach ($map as $in => $col) {
                if (array_key_exists($in, $v)) {
                    $profile[$col] = $v[$in];
                }
            }
            $user->profile()->updateOrCreate(['user_id' => $user->id], $profile);
        });

        return $this->ok((new SessionResource($user->fresh('profile'), null))->resolve($request));
    }
}
