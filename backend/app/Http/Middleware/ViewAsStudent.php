<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

/**
 * Admin â†’ Students â†’ a student: the admin's summary of the student (tests and their types, marks,
 * rank, free tests, plans) comes from the student's own API, read-only.
 *
 * A request with the header `X-View-As-Student: <student id>` to one of the student read routes below
 * is answered as that student, when the signed-in user may manage students. Changes (anything but GET)
 * are refused on those routes; on every other route the header is ignored, so the admin's own actions
 * on the same page (parent details, plans, status) still run as the admin.
 */
class ViewAsStudent
{
    public const HEADER = 'X-View-As-Student';

    /** Student routes an admin may read as the student (URIs after /api/v1/). */
    public const ROUTES = [
        'auth/me',
        'attempts',
        'leaderboard/overall',
        'subscription',
        // Test logs → "View result": the result of one of the student's tests.
        'results/{attempt}',
        'results/{attempt}/review',
    ];

    /** Result routes that Test logs and Results members may also read as the student. */
    private const RESULT_ROUTES = ['results/{attempt}', 'results/{attempt}/review'];

    public function handle(Request $request, Closure $next): Response
    {
        $id = $request->header(self::HEADER);
        $uri = Str::after((string) $request->route()?->uri(), 'api/v1/');
        if ($id === null || $id === '' || ! in_array($uri, self::ROUTES, true)) {
            return $next($request);
        }

        $admin = $request->user();
        // A test's result is also opened from Test logs and Results, by members who can see those.
        $sections = in_array($uri, self::RESULT_ROUTES, true) ? ['students', 'test_logs', 'results'] : ['students'];
        if (! $admin || ! collect($sections)->contains(fn (string $s) => $admin->hasAccess($s))) {
            throw new ApiException(403, 'You do not have permission to perform this action.', 'forbidden');
        }
        if (! $request->isMethod('GET')) {
            throw new ApiException(403, 'This is a view-only copy of the studentâ€™s account.', 'view_only');
        }
        $student = User::query()->where('role', User::ROLE_STUDENT)->find((int) $id);
        if (! $student) {
            throw new ApiException(404, 'Student not found.', 'not_found');
        }

        // Answered as the student ($request->user(), used by every controller) for this request only;
        // the signed-in guard keeps the admin, who is also kept here for checks on the real viewer.
        $request->attributes->set('viewed_by', $admin);
        $request->setUserResolver(fn () => $student);

        return $next($request);
    }
}
