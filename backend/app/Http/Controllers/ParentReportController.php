<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Models\Profile;
use App\Models\User;
use App\Notifications\ParentReportNotification;
use App\Services\Scoring\ParentReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Notification;

/** Parent / guardian progress report: settings, send now, private link, and the public read-only page. */
class ParentReportController extends Controller
{
    public function __construct(private readonly ParentReportService $reports) {}

    /** GET /parent-report */
    public function settings(Request $request): JsonResponse
    {
        return $this->ok($this->present($request->user()));
    }

    /** PUT /parent-report { parentName?, parentEmail?, weekly } */
    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'parentName' => ['nullable', 'string', 'max:120'],
            'parentEmail' => ['nullable', 'email:rfc', 'max:255'],
            'weekly' => ['required', 'boolean'],
        ]);
        $data += ['parentName' => null, 'parentEmail' => null];
        $user = $request->user();
        if ($data['parentEmail'] && strcasecmp($data['parentEmail'], $user->email) === 0) {
            throw new ApiException(422, 'Use your parent’s email, not your own.', 'validation_failed', ['parentEmail' => ['Use your parent’s email, not your own.']]);
        }

        $user->profile()->firstOrCreate([])->forceFill([
            'parent_name' => $data['parentName'] ?: null,
            'parent_email' => $data['parentEmail'] ? mb_strtolower($data['parentEmail']) : null,
            'parent_weekly_report' => $data['weekly'] && $data['parentEmail'] !== null,
        ])->save();

        return $this->ok($this->present($user->fresh('profile')));
    }

    /** POST /parent-report/send — email the report to the parent now. */
    public function send(Request $request): JsonResponse
    {
        $user = $request->user()->loadMissing('profile');
        $email = $user->profile?->parent_email;
        if (! $email) {
            throw new ApiException(422, 'Add your parent’s email first.', 'parent_email_missing');
        }

        Notification::route('mail', $email)->notify(new ParentReportNotification($user->name, $user->profile->parent_name, $this->reports->week($user), $this->reports->link($user)));

        return $this->ok(['sent' => true]);
    }

    /** POST /parent-report/link — make a new private link (the old one stops working). */
    public function rotateLink(Request $request): JsonResponse
    {
        $this->reports->token($request->user(), rotate: true);

        return $this->ok($this->present($request->user()->fresh('profile')));
    }

    /** GET /public/parent-report/{token} — no sign-in; only the first name and study numbers are shown. */
    public function publicReport(string $token): JsonResponse
    {
        $profile = Profile::query()->where('parent_report_token', $token)->first();
        $student = $profile?->user;
        if (! $student || $student->role !== User::ROLE_STUDENT || $student->status === 'suspended') {
            throw new ApiException(404, 'This report link is not valid any more. Ask your child for a new one.', 'not_found');
        }

        return $this->ok($this->reports->report($student));
    }

    /** @return array{parentName: ?string, parentEmail: ?string, weekly: bool, link: string} */
    private function present(User $user): array
    {
        $user->loadMissing('profile');

        return [
            'parentName' => $user->profile?->parent_name,
            'parentEmail' => $user->profile?->parent_email,
            'weekly' => (bool) $user->profile?->parent_weekly_report,
            'link' => $this->reports->link($user),
        ];
    }
}
