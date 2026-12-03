<?php

use App\Exceptions\ApiException;
use App\Http\Middleware\EnsureEmailIsVerified;
use App\Http\Middleware\EnsurePermission;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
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
        ]);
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
    })->create();
