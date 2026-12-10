<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\User;
use App\Support\LocalTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Journey tracking.
 *  - POST /track: the browser sends batches of events (page views, leaves with time spent, back
 *    navigation, clicks, form steps, test actions, errors). Signed-in users are attached from the token.
 *  - GET /admin/activity…: the super admin reads journeys, per student or per session.
 */
class ActivityController extends Controller
{
    /** POST /track { sessionId, events: [{ category, action, label?, data?, url, title?, referrer?, step?, status?, error?, durationMs?, at? }] } */
    public function store(Request $request): JsonResponse
    {
        $v = $request->validate([
            'sessionId' => ['required', 'string', 'max:100', 'regex:/^[A-Za-z0-9_-]+$/'],
            'events' => ['required', 'array', 'min:1', 'max:50'],
            'events.*.category' => ['required', 'string', 'max:100'],
            'events.*.action' => ['required', 'string', 'max:100'],
            'events.*.label' => ['nullable', 'string', 'max:255'],
            'events.*.data' => ['nullable', 'array'],
            'events.*.url' => ['required', 'string', 'max:500'],
            'events.*.title' => ['nullable', 'string', 'max:255'],
            'events.*.referrer' => ['nullable', 'string', 'max:500'],
            'events.*.step' => ['nullable', 'integer', 'min:0', 'max:1000'],
            'events.*.status' => ['nullable', 'in:info,success,warning,error'],
            'events.*.error' => ['nullable', 'string', 'max:2000'],
            'events.*.durationMs' => ['nullable', 'integer', 'min:0', 'max:86400000'],
            'events.*.at' => ['nullable', 'date'],
        ]);

        /** @var User|null $user */
        $user = Auth::guard('sanctum')->user();
        $ua = mb_substr((string) $request->userAgent(), 0, 1000);
        $now = now();

        $rows = collect($v['events'])->map(function (array $e) use ($v, $user, $request, $ua, $now) {
            $at = isset($e['at']) ? Carbon::parse($e['at']) : $now;
            // Never trust a client clock far from ours.
            if ($at->diffInMinutes($now, true) > 60) {
                $at = $now;
            }
            $data = isset($e['data']) ? json_encode(array_slice($e['data'], 0, 30), JSON_UNESCAPED_UNICODE) : null;

            return [
                'session_id' => $v['sessionId'],
                'user_type' => $user?->role ?? 'guest',
                'user_id' => $user?->id,
                'email' => $user?->email,
                'name' => $user?->name,
                'phone' => $user?->mobile,
                'page_url' => $e['url'],
                'page_title' => $e['title'] ?? null,
                'referrer' => $e['referrer'] ?? null,
                'event_category' => $e['category'],
                'event_action' => $e['action'],
                'event_label' => $e['label'] ?? null,
                'event_data' => $data !== false && $data !== null && strlen($data) <= 8000 ? $data : null,
                'step_number' => $e['step'] ?? null,
                'status' => $e['status'] ?? 'info',
                'error_message' => $e['error'] ?? null,
                'duration_ms' => $e['durationMs'] ?? null,
                'ip_address' => $request->ip(),
                'user_agent' => $ua,
                'device_type' => ActivityLog::deviceFrom($ua),
                'created_at' => $at,
                'updated_at' => $now,
            ];
        })->all();

        ActivityLog::query()->insert($rows);

        return response()->json(null, 204);
    }

    /** GET /admin/activity?userId=&sessionId=&category=&action=&status=&q=&from=&to=&days=&page= */
    public function index(Request $request): JsonResponse
    {
        $f = $this->validatedFilters($request, true);

        $page = $this->filteredQuery($f)
            ->orderByDesc('id')
            ->paginate($f['perPage'] ?? 50);

        return response()->json([
            'data' => collect($page->items())->map(fn (ActivityLog $a) => $a->toApi()),
            'meta' => ['page' => $page->currentPage(), 'perPage' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    /** GET /admin/activity/dates — distinct local dates (newest first) with event counts for the current filters. */
    public function dates(Request $request): JsonResponse
    {
        $f = $this->validatedFilters($request, false);
        $counts = [];

        $timestamps = $this->filteredQuery($f)
            ->orderByDesc('created_at')
            ->limit(15000)
            ->toBase()
            ->pluck('created_at');

        // Stored UTC → local date. Plain strings and one conversion per minute (not a Carbon object per row).
        $utc = new \DateTimeZone('UTC');
        $local = new \DateTimeZone(LocalTime::zone());
        $byMinute = [];
        foreach ($timestamps as $ts) {
            if ($ts === null) {
                continue;
            }
            $minute = substr((string) $ts, 0, 16);
            $d = $byMinute[$minute] ??= (new \DateTimeImmutable($minute, $utc))->setTimezone($local)->format('Y-m-d');
            $counts[$d] = ($counts[$d] ?? 0) + 1;
        }

        $rows = [];
        foreach ($counts as $date => $count) {
            $rows[] = ['date' => $date, 'count' => $count];
        }

        return $this->ok($rows);
    }

    /** @return array<string, mixed> */
    private function validatedFilters(Request $request, bool $withPaging): array
    {
        $rules = [
            'userId' => ['nullable', 'integer'],
            'sessionId' => ['nullable', 'string', 'max:100'],
            'userType' => ['nullable', 'string', 'max:50'],
            'category' => ['nullable', 'string', 'max:100'],
            'action' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:info,success,warning,error'],
            'q' => ['nullable', 'string', 'max:100'],
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date'],
            'days' => ['nullable', 'integer', 'min:1', 'max:90'],
        ];
        if ($withPaging) {
            $rules['page'] = ['nullable', 'integer', 'min:1'];
            $rules['perPage'] = ['nullable', 'integer', 'min:10', 'max:200'];
        }

        return $request->validate($rules);
    }

    /** @param array<string, mixed> $f */
    private function filteredQuery(array $f): Builder
    {
        $since = null;
        if (! empty($f['days']) && empty($f['from']) && empty($f['sessionId'])) {
            $days = (int) $f['days'];
            $since = $days === 1 ? LocalTime::startOfDayUtc() : now()->subDays($days);
        }

        return ActivityLog::query()
            ->when($f['userId'] ?? null, fn ($q, $v) => $q->where('user_id', $v))
            ->when($f['sessionId'] ?? null, fn ($q, $v) => $q->where('session_id', $v))
            ->when($f['userType'] ?? null, fn ($q, $v) => $q->where('user_type', $v))
            ->when($f['category'] ?? null, fn ($q, $v) => $q->where('event_category', $v))
            ->when($f['action'] ?? null, fn ($q, $v) => $q->where('event_action', $v))
            ->when($f['status'] ?? null, fn ($q, $v) => $q->where('status', $v))
            ->when($since, fn ($q, $v) => $q->where('created_at', '>=', $v))
            ->when($f['from'] ?? null, fn ($q, $v) => $q->where('created_at', '>=', LocalTime::startOfDayUtc($v)))
            ->when($f['to'] ?? null, fn ($q, $v) => $q->where('created_at', '<=', LocalTime::endOfDayUtc($v)))
            ->when($f['q'] ?? null, function ($q, $v) {
                $like = '%'.addcslashes($v, '%_\\').'%';
                $q->where(fn ($w) => $w->where('email', 'like', $like)->orWhere('name', 'like', $like)->orWhere('page_url', 'like', $like)->orWhere('event_label', 'like', $like));
            });
    }

    /**
     * GET /admin/activity/students?q= — find a student by ID, name, email or mobile (for the activity
     * search box), with how many events they have and when they were last seen.
     */
    public function students(Request $request): JsonResponse
    {
        $q = trim((string) $request->validate(['q' => ['required', 'string', 'min:1', 'max:80']])['q']);
        $like = '%'.addcslashes($q, '%_\\').'%';

        $users = User::query()->where('role', User::ROLE_STUDENT)
            ->where(function ($w) use ($q, $like) {
                if (ctype_digit($q)) {
                    $w->whereKey((int) $q)->orWhere('mobile', 'like', $like);
                }
                $w->orWhere('name', 'like', $like)->orWhere('email', 'like', $like);
            })
            ->orderByRaw('CASE WHEN name LIKE ? THEN 0 ELSE 1 END', [addcslashes($q, '%_\\').'%'])
            ->orderBy('name')->limit(10)->get(['id', 'name', 'email', 'mobile']);

        $stats = ActivityLog::query()->whereIn('user_id', $users->pluck('id'))
            ->select('user_id', DB::raw('COUNT(*) AS events'), DB::raw('MAX(created_at) AS last_seen'))
            ->groupBy('user_id')->get()->keyBy('user_id');

        return $this->ok($users->map(fn (User $u) => [
            'id' => (string) $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'mobile' => $u->mobile,
            'events' => (int) ($stats[$u->id]->events ?? 0),
            'lastSeen' => isset($stats[$u->id]) ? Carbon::parse($stats[$u->id]->last_seen)->toIso8601String() : null,
        ])->all());
    }

    /** GET /admin/activity/summary?days=7 — visitors, top pages, where people leave or go back, errors. */
    public function summary(Request $request): JsonResponse
    {
        $days = min(90, max(1, $request->integer('days', 7)));
        // "Today" starts at local midnight; 7 / 30 days count back from now.
        $since = $days === 1 ? LocalTime::startOfDayUtc() : now()->subDays($days);
        $userId = $request->integer('userId') ?: null;
        // One student only, when chosen in the search box.
        $base = fn () => ActivityLog::query()->where('created_at', '>=', $since)->when($userId, fn ($q, $v) => $q->where('user_id', $v));

        $views = $base()->where('event_category', 'page')->where('event_action', 'view');

        $activeUsers = $userId ? [] : (function () use ($views) {
            $rows = (clone $views)->whereNotNull('user_id')
                ->selectRaw('user_id, COUNT(*) AS page_views, MAX(created_at) AS last_seen')
                ->groupBy('user_id')
                ->orderByDesc('last_seen')
                ->limit(200)
                ->get();
            $users = User::query()->whereIn('id', $rows->pluck('user_id'))->get(['id', 'name', 'email', 'mobile'])->keyBy('id');

            return $rows->map(function ($r) use ($users) {
                $u = $users->get($r->user_id);

                return [
                    'id' => (string) $r->user_id,
                    'name' => $u?->name ?? 'Deleted student',
                    'email' => $u?->email ?? '',
                    'mobile' => $u?->mobile,
                    'events' => (int) $r->page_views,
                    'lastSeen' => $r->last_seen ? Carbon::parse($r->last_seen)->toIso8601String() : null,
                ];
            })->values()->all();
        })();

        return $this->ok([
            'days' => $days,
            'sessions' => (clone $views)->distinct()->count('session_id'),
            'students' => (clone $views)->whereNotNull('user_id')->distinct()->count('user_id'),
            'activeUsers' => $activeUsers,
            'pageViews' => (clone $views)->count(),
            'errors' => $base()->where('status', 'error')->count(),
            'topPages' => (clone $views)->select('page_url', DB::raw('COUNT(*) AS views'), DB::raw('COUNT(DISTINCT session_id) AS visitors'))
                ->groupBy('page_url')->orderByDesc('views')->limit(10)->get()
                ->map(fn ($r) => ['page' => $r->page_url, 'views' => (int) $r->views, 'visitors' => (int) $r->visitors]),
            'avgTimeOnPage' => $base()->where('event_category', 'page')->where('event_action', 'leave')->whereNotNull('duration_ms')
                ->select('page_url', DB::raw('AVG(duration_ms) AS avg_ms'), DB::raw('COUNT(*) AS n'))
                ->groupBy('page_url')->having('n', '>=', 1)->orderByDesc('n')->limit(10)->get()
                ->map(fn ($r) => ['page' => $r->page_url, 'avgSeconds' => (int) round($r->avg_ms / 1000), 'leaves' => (int) $r->n]),
            'backFrom' => $base()->where('event_category', 'navigation')->where('event_action', 'back')
                ->select('referrer', DB::raw('COUNT(*) AS n'))->groupBy('referrer')->orderByDesc('n')->limit(10)->get()
                ->map(fn ($r) => ['page' => $r->referrer, 'count' => (int) $r->n]),
            'exitPages' => $base()->where('event_category', 'page')->where('event_action', 'exit')
                ->select('page_url', DB::raw('COUNT(*) AS n'))->groupBy('page_url')->orderByDesc('n')->limit(10)->get()
                ->map(fn ($r) => ['page' => $r->page_url, 'count' => (int) $r->n]),
            'topActions' => $base()->whereNotIn('event_category', ['page', 'navigation'])
                ->select('event_category', 'event_action', DB::raw('COUNT(*) AS n'))->groupBy('event_category', 'event_action')->orderByDesc('n')->limit(12)->get()
                ->map(fn ($r) => ['category' => $r->event_category, 'action' => $r->event_action, 'count' => (int) $r->n]),
        ]);
    }
}
