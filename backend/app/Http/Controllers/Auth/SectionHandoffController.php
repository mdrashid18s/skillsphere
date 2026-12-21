<?php

namespace App\Http\Controllers\Auth;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\SessionResource;
use App\Models\User;
use App\Services\Authentication\RegistrationService;
use App\Support\Section;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Moving a signed-in user from one site to another (the main site → the Classes or the Entrance site).
 * Each site keeps its own sign-in (its own address, its own browser storage), so instead of signing in
 * again the old site asks for a one-time code here and opens the new site with it; the new site trades
 * the code for its own sign-in. A code works once, for one site, for two minutes (config/sections.php).
 * No password or token ever travels in the address.
 */
class SectionHandoffController extends Controller
{
    public function __construct(private readonly RegistrationService $registration) {}

    /** POST /auth/handoff { section: class|entrance } (signed in) → { code, expiresIn } */
    public function create(Request $request): JsonResponse
    {
        $section = $request->validate(['section' => ['required', Rule::in([Section::CLASSES, Section::ENTRANCE])]])['section'];
        $code = Str::random(64);
        $ttl = max(10, (int) config('sections.handoff_ttl', 120));
        Cache::put($this->key($code), ['user' => $request->user()->id, 'section' => $section], $ttl);

        return $this->ok(['code' => $code, 'expiresIn' => $ttl]);
    }

    /** POST /auth/handoff/redeem { code } (from the site the code was made for) → a session, as after signing in */
    public function redeem(Request $request): JsonResponse
    {
        $code = (string) $request->validate(['code' => ['required', 'string', 'size:64']])['code'];
        // pull: the code is gone after its first use, whether it works or not.
        $entry = Cache::pull($this->key($code));
        $user = is_array($entry) ? User::query()->find($entry['user']) : null;
        if (! $user || $entry['section'] !== Section::current()) {
            throw new ApiException(401, 'This sign-in link has expired. Please sign in.', 'handoff_invalid');
        }
        if (! $user->isVerified() || $user->status === 'suspended') {
            throw new ApiException(403, 'This account can’t sign in here. Contact support.', 'account_unavailable');
        }
        ['token' => $token, 'user' => $user] = $this->registration->session($user->load('profile'));

        return $this->ok((new SessionResource($user, $token))->resolve($request));
    }

    /** The code itself is never stored, only its hash. */
    private function key(string $code): string
    {
        return 'section-handoff:'.hash('sha256', $code);
    }
}
