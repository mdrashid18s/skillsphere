<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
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
        if (($v['parentMobile'] ?? null) && $v['parentMobile'] === ($v['mobile'] ?? $user->mobile)) {
            throw new ApiException(422, 'Use your parent’s number, not your own.', 'validation_failed', ['parentMobile' => ['Use your parent’s number, not your own.']]);
        }
        if (($v['parentEmail'] ?? null) && strcasecmp($v['parentEmail'], $user->email) === 0) {
            throw new ApiException(422, 'Use your parent’s email, not your own.', 'validation_failed', ['parentEmail' => ['Use your parent’s email, not your own.']]);
        }

        DB::transaction(function () use ($user, $v) {
            $user->fill(array_intersect_key($v, array_flip(['name', 'mobile'])))->save();
            $map = ['currentClass' => 'current_class', 'board' => 'board', 'targetExam' => 'target_exam', 'subjectLevels' => 'subject_levels', 'city' => 'city', 'dateOfBirth' => 'date_of_birth', 'notifyResults' => 'notify_results', 'notifyWeekly' => 'notify_weekly', 'notifyStreak' => 'notify_streak', 'parentName' => 'parent_name', 'parentMobile' => 'parent_mobile', 'parentEmail' => 'parent_email'];
            $profile = [];
            foreach ($map as $in => $col) {
                if (array_key_exists($in, $v)) {
                    $profile[$col] = $v[$in];
                }
            }
            if (array_key_exists('currentClass', $v) && $v['currentClass']) {
                $profile['active_track'] = 'class';
            } elseif (array_key_exists('targetExam', $v) && $v['targetExam'] && empty($v['currentClass'])) {
                $profile['active_track'] = 'exam';
            }
            // Staff (My profile) change only their name and mobile: no student profile is made for them.
            if ($profile !== [] || ! $user->isStaff()) {
                $user->profile()->updateOrCreate(['user_id' => $user->id], $profile);
            }
        });

        return $this->ok((new SessionResource($user->fresh('profile'), null))->resolve($request));
    }
}
