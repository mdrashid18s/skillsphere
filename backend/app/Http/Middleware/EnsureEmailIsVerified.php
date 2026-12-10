<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureEmailIsVerified
{
    public function handle(Request $request, Closure $next): Response
    {
        // An admin viewing a student's pages (ViewAsStudent): the admin is the one signed in, so the
        // student's own email or suspension doesn't block the view.
        if ($request->attributes->has('viewed_by')) {
            return $next($request);
        }
        $user = $request->user();
        if (! $user || ! $user->isVerified()) {
            throw new ApiException(403, 'Please verify your email to continue.', 'email_unverified');
        }
        if ($user->status === 'suspended') {
            throw new ApiException(403, 'This account is suspended.', 'account_suspended');
        }

        return $next($request);
    }
}
