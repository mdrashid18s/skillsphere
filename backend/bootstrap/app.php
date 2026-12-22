<?php

use App\Exceptions\ApiException;
use App\Http\Middleware\EncryptIds;
use App\Http\Middleware\EnsureEmailIsVerified;
use App\Http\Middleware\EnsurePermission;
use App\Http\Middleware\ViewAsStudent;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'permission' => EnsurePermission::class,
            'verified.api' => EnsureEmailIsVerified::class,
            'view.as' => ViewAsStudent::class,
        ]);
        // Check admin access right after sign-in, before route-model binding: no access is a 403, never a 404.
        $middleware->appendToPriorityList(AuthenticatesRequests::class, EnsurePermission::class);
        // Ids travel as AES tokens: decrypted before anything reads them, encrypted in every JSON reply.
        $middleware->api(prepend: [EncryptIds::class]);
        $middleware->prependToPriorityList(SubstituteBindings::class, EncryptIds::class);
        // A formatted text (an email template, an announcement) is many small pieces, and a space at the end of a
        // piece is part of the text ("Bring your " + bold "kit"). Their requests clean their own plain fields.
        $formatted = fn (Request $request) => $request->is('api/v1/admin/emails/*', 'api/v1/admin/email-templates/*', 'api/v1/admin/announcements', 'api/v1/admin/announcements/*');
        $middleware->trimStrings(except: [$formatted]);
        $middleware->convertEmptyStringsToNull(except: [$formatted]);
        // The API has no sign-in page to redirect to: a missing or expired token is a 401 (never a 500).
        $middleware->redirectGuestsTo(fn (Request $request) => $request->is('api/*') ? null : '/');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Uniform error envelope: { message, code, errors } — see apis/README.md.
        $json = fn (int $status, string $message, string $code, array $errors = []) => response()->json(array_filter(['message' => $message, 'code' => $code, 'errors' => $errors ?: null]), $status);

        $exceptions->render(fn (ApiException $e) => $json($e->getStatusCode(), $e->getMessage(), $e->errorCode, $e->errors));
        // The message is the first real reason ("Use letters and spaces only…"), so a toast never just says "Validation failed".
        $exceptions->render(fn (ValidationException $e, Request $r) => $r->is('api/*') ? $json(422, $e->validator->errors()->first() ?: 'Please check the details and try again.', 'validation_failed', $e->errors()) : null);
        $exceptions->render(fn (AuthenticationException $e, Request $r) => $r->is('api/*') ? $json(401, 'Your session has expired. Please sign in again.', 'unauthenticated') : null);
        $exceptions->render(fn (NotFoundHttpException $e, Request $r) => $r->is('api/*') ? $json(404, $e->getPrevious() instanceof ModelNotFoundException ? 'Not found.' : ($e->getMessage() ?: 'Not found.'), 'not_found') : null);
        $exceptions->render(fn (TooManyRequestsHttpException $e, Request $r) => $r->is('api/*') ? $json(429, 'Too many requests. Please slow down.', 'rate_limited') : null);
        // Anything else never shows its technical message (SQL, file paths…) to the person using the site,
        // even with APP_DEBUG on: they get a plain message; the details are in storage/logs/laravel.log.
        $exceptions->render(function (Throwable $e, Request $r) use ($json) {
            if (! $r->is('api/*')) {
                return null;
            }
            if ($e instanceof HttpExceptionInterface) {
                $status = $e->getStatusCode();

                return $json($status, match (true) {
                    $status === 403 => 'You do not have permission to do this.',
                    $status === 405 => 'This action is not available.',
                    $status === 413 => 'The file is too large.',
                    $status === 503 => 'The site is being updated. Please try again in a few minutes.',
                    $status < 500 => 'This request could not be completed.',
                    default => 'Something went wrong. Please try again in a moment.',
                }, $status === 403 ? 'forbidden' : 'http_error');
            }

            return $e instanceof QueryException || $e instanceof PDOException
                ? $json(503, 'Something went wrong on our side. Please try again in a moment.', 'service_unavailable')
                : $json(500, 'Something went wrong. Please try again in a moment.', 'server_error');
        });
    })->create();
