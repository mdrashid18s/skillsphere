<?php

namespace App\Http\Middleware;

use App\Models\AuditLog;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Records every change an admin makes through /admin/* (anything but GET): who, what, which record,
 * the data sent (passwords, codes and files removed) and the result status.
 */
class AuditAdminChanges
{
    /** Never stored. */
    private const SECRET = ['password', 'password_confirmation', 'currentPassword', 'code', 'secret', 'token', 'file', 'image'];

    /** Readable verbs for the HTTP methods / last path words. */
    private const VERBS = ['POST' => 'create', 'PUT' => 'update', 'PATCH' => 'update', 'DELETE' => 'delete'];

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (! in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true) && $request->user()) {
            try {
                $this->record($request, $response);
            } catch (Throwable $e) {
                Log::warning('Audit log failed', ['error' => $e->getMessage()]);
            }
        }

        return $response;
    }

    private function record(Request $request, Response $response): void
    {
        // /api/v1/admin/plans/5            → plans, 5,  plans.update
        // /api/v1/admin/subscriptions/9/approve → subscriptions, 9, subscriptions.approve
        $parts = array_values(array_filter(explode('/', (string) preg_replace('#^api/v1/admin/?#', '', $request->path()))));
        $entity = $parts[0] ?? 'admin';
        $id = null;
        $verb = self::VERBS[$request->method()] ?? strtolower($request->method());
        foreach (array_slice($parts, 1) as $p) {
            if (preg_match('/^\d+$/', $p)) {
                $id ??= $p;
            } else {
                $verb = str_replace('-', '_', $p);
            }
        }
        // catalog/{type}/{id}: the type is the real entity.
        if ($entity === 'catalog' && isset($parts[1]) && ! ctype_digit($parts[1])) {
            $entity = $parts[1];
        }

        $data = Arr::except($request->except(self::SECRET), self::SECRET);
        $json = json_encode($data, JSON_UNESCAPED_UNICODE);
        if ($json !== false && strlen($json) > 6000) {
            $data = ['note' => 'Too large to store', 'keys' => array_keys($data)];
        }

        AuditLog::query()->create([
            'user_id' => $request->user()->id,
            'user_name' => $request->user()->name,
            'action' => mb_substr("{$entity}.{$verb}", 0, 60),
            'method' => $request->method(),
            'path' => mb_substr('/'.$request->path(), 0, 255),
            'entity_type' => mb_substr($entity, 0, 60),
            'entity_id' => $id,
            'changes' => $data ?: null,
            'status' => $response->getStatusCode(),
            'ip_address' => $request->ip(),
            'user_agent' => mb_substr((string) $request->userAgent(), 0, 255),
        ]);
    }
}
