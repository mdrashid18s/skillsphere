<?php

namespace App\Http\Controllers;

use App\Http\Requests\ContactMessageRequest;
use App\Models\ContactMessage;
use App\Models\PlatformSetting;
use App\Models\User;
use App\Notifications\ContactMessageReceived;
use App\Services\Security\CaptchaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Notification;

/** Public Contact us page: the contact details the admin set, and the message form. */
class ContactController extends Controller
{
    public const DETAILS_KEY = 'contact_details';

    public const DETAIL_FIELDS = ['email', 'phone', 'whatsapp', 'address', 'hours'];

    /**
     * Contact details with every field present (null when not set).
     *
     * @return array<string, string|null>
     */
    public static function details(): array
    {
        $saved = (array) PlatformSetting::get(self::DETAILS_KEY, []);

        return collect(self::DETAIL_FIELDS)->mapWithKeys(fn (string $f) => [$f => filled($saved[$f] ?? null) ? (string) $saved[$f] : null])->all();
    }

    /** GET /public/contact */
    public function show(): JsonResponse
    {
        return $this->ok(self::details());
    }

    /** GET /public/captcha — a new security-check picture for the message form. */
    public function captcha(CaptchaService $captcha): JsonResponse
    {
        $issued = $captcha->issue();

        return $this->ok(['token' => $issued['token'], 'image' => $issued['image'], 'expiresIn' => CaptchaService::TTL_MINUTES * 60]);
    }

    /**
     * POST /public/contact — a visitor's message is saved as an inquiry and emailed to the super admins.
     * A logged-in student's message becomes a support ticket instead, so it shows in their Messages
     * (admin: Messages → Queries) and they can read the reply there.
     */
    public function store(ContactMessageRequest $request): JsonResponse
    {
        $data = $request->safe()->only(['name', 'email', 'phone', 'topic', 'message']);
        $user = Auth::guard('sanctum')->user();

        if ($user instanceof User && $user->role === User::ROLE_STUDENT) {
            $topic = ContactMessageReceived::TOPIC_LABELS[$data['topic']] ?? 'Message';
            $ticket = SupportTicketController::raise($user, $data['topic'], $topic.' (from Contact us)', $data['message']);

            return $this->ok(['id' => (string) $ticket->id, 'ticketId' => (string) $ticket->id], 201);
        }

        $message = ContactMessage::query()->create([
            ...$data,
            'user_id' => $user?->id,
            'ip' => $request->ip(),
        ]);

        $admins = User::query()->where('role', User::ROLE_SUPER_ADMIN)->get();
        Notification::send($admins, new ContactMessageReceived($message));

        return $this->ok(['id' => (string) $message->id], 201);
    }
}
