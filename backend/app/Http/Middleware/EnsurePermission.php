<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Admin access by section and action (config/permissions.php).
 *
 * Usage: ->middleware('permission:questions')                 // action from the HTTP method
 *        ->middleware('permission:subscriptions.update')      // a named action
 *        ->middleware('permission:catalog.view,questions.view') // any of
 *
 * Without an action: GET/HEAD = view, POST = add, PUT/PATCH = update, DELETE = delete.
 */
class EnsurePermission
{
    public function handle(Request $request, Closure $next, string ...$permissions): Response
    {
        $user = $request->user();
        foreach ($permissions as $permission) {
            [$section, $action] = str_contains($permission, '.') ? explode('.', $permission, 2) : [$permission, self::actionFor($request)];
            if ($user?->hasAccess($section, $action)) {
                return $next($request);
            }
        }

        throw new ApiException(403, 'You do not have permission to perform this action.', 'forbidden');
    }

    private static function actionFor(Request $request): string
    {
        return match ($request->method()) {
            'POST' => 'add',
            'PUT', 'PATCH' => 'update',
            'DELETE' => 'delete',
            default => 'view',
        };
    }
}
