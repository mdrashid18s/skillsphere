<?php

namespace App\Http\Controllers;

use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Services\Subscriptions\SubscriptionService;
use App\Services\Testing\TestRules;
use App\Support\QuestionStats;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

/**
 * Public (no sign-in) catalog for the marketing pages:
 *   /classes, /tests/entrance               → every class / exam with its plan
 *   /classes/{slug}, /tests/entrance/{slug}  → subjects → topics and the free topic tests
 * Only active items are shown. Read straight from the database, so edits show immediately.
 */
class PublicCatalogController extends Controller
{
    public const CACHE_VERSION_KEY = 'public:catalog:v';

    public function __construct(private readonly SubscriptionService $subscriptions, private readonly TestRules $rules) {}

    public static function flushCache(): void
    {
        Cache::increment(self::CACHE_VERSION_KEY);
        QuestionStats::flush();
    }

    /** GET /public/catalog */
    public function index(): JsonResponse
    {
        $v = (int) Cache::get(self::CACHE_VERSION_KEY, 1);

        return $this->ok(Cache::remember("public:catalog:v{$v}:index", 120, function () {
            // Live questions per class / exam; kept until a question changes (the rest here refreshes every 2 minutes).
            $questions = fn (string $col) => QuestionStats::remember("live-by-{$col}", fn () => Question::query()->where('status', 'active')->whereNotNull($col)->groupBy($col)->selectRaw("{$col} AS k, COUNT(*) AS n")->pluck('n', 'k')->map(fn ($n) => (int) $n)->all());
            $byClass = $questions('class_id');
            $byExam = $questions('entrance_exam_id');
            $plans = Plan::query()->where('is_active', true)->get();

            return [
                'freeTestLimit' => $this->subscriptions->freeTestLimit(),
                'rules' => $this->rules->toApi(),
                'classes' => SchoolClass::query()->where('is_active', true)->withCount(['subjects' => fn ($q) => $q->where('is_active', true)])->orderBy('level')->get()
                    ->map(fn (SchoolClass $c) => [
                        'slug' => $c->slug,
                        'name' => $c->name,
                        'level' => $c->level,
                        'stage' => self::stage($c->level),
                        'subjectCount' => $c->subjects_count,
                        'questionCount' => (int) ($byClass[$c->id] ?? 0),
                        'planPrice' => $plans->firstWhere('class_id', $c->id)?->price,
                        'planTests' => $plans->firstWhere('class_id', $c->id)?->test_count,
                    ])->values()->all(),
                'exams' => EntranceExam::query()->where('is_active', true)->withCount(['subjects' => fn ($q) => $q->where('is_active', true)])->orderBy('id')->get()
                    ->map(fn (EntranceExam $e) => [
                        'slug' => $e->slug,
                        'name' => $e->name,
                        'shortName' => $e->short_name,
                        'conductedBy' => $e->conducted_by,
                        'description' => $e->description,
                        'subjectCount' => $e->subjects_count,
                        'questionCount' => (int) ($byExam[$e->id] ?? 0),
                        'planPrice' => $plans->firstWhere('entrance_exam_id', $e->id)?->price,
                        'planTests' => $plans->firstWhere('entrance_exam_id', $e->id)?->test_count,
                    ])->values()->all(),
            ];
        }));
    }

    /** GET /public/catalog/{category}/{slug} — category: class | entrance */
    public function show(string $category, string $slug): JsonResponse
    {
        $v = (int) Cache::get(self::CACHE_VERSION_KEY, 1);

        return $this->ok(Cache::remember("public:catalog:v{$v}:{$category}:{$slug}", 120, function () use ($category, $slug) {
            $isClass = $category === 'class';
            $owner = $isClass
                ? SchoolClass::query()->where('slug', $slug)->where('is_active', true)->firstOrFail()
                : EntranceExam::query()->where('slug', $slug)->where('is_active', true)->firstOrFail();

            $subjects = $owner->subjects()->where('is_active', true)
                ->with(['topics' => fn ($q) => $q->where('is_active', true)])
                ->get();
            // Active questions per topic (tests are per topic).
            $counts = QuestionStats::remember("live-topic-counts:{$category}:{$owner->id}", fn () => Question::query()->where('status', 'active')->whereIn('subject_id', $subjects->pluck('id'))
                ->groupBy('topic_id')->selectRaw('topic_id AS k, COUNT(*) AS n')->pluck('n', 'k')->map(fn ($n) => (int) $n)->all());
            $plan = Plan::query()->where('is_active', true)->where($isClass ? 'class_id' : 'entrance_exam_id', $owner->id)->first();
            $rules = $this->rules->toApi($isClass ? $owner->id : null, $isClass ? null : $owner->id);

            return [
                'category' => $category,
                'owner' => [
                    'id' => (string) $owner->id,
                    'slug' => $owner->slug,
                    'name' => $owner->name,
                    'shortName' => $isClass ? $owner->name : $owner->short_name,
                    'description' => $isClass ? self::stage($owner->level) : $owner->description,
                    'conductedBy' => $isClass ? null : $owner->conducted_by,
                    'level' => $isClass ? $owner->level : null,
                ],
                'subjects' => $subjects->map(fn (Subject $s) => [
                    'id' => (string) $s->id,
                    'name' => $s->name,
                    'icon' => $s->icon,
                    'description' => $s->description,
                    'questionCount' => $s->topics->sum(fn ($t) => (int) ($counts[$t->id] ?? 0)),
                    'topics' => $s->topics->map(fn ($t) => [
                        'id' => (string) $t->id,
                        'name' => $t->name,
                        'questionCount' => (int) ($counts[$t->id] ?? 0),
                    ])->values()->all(),
                ])->values()->all(),
                'freeTests' => $this->freeTests($subjects, $counts, $this->subscriptions->freeTestLimit()),
                'freeTestLimit' => $this->subscriptions->freeTestLimit(),
                'rules' => $rules,
                'plan' => $plan ? ['id' => (string) $plan->id, 'name' => $plan->name, 'price' => $plan->price, 'testCount' => $plan->test_count, 'features' => array_values($plan->features ?? []), 'durationDays' => $plan->duration_days] : null,
            ];
        }));
    }

    /**
     * Suggested free topic tests: topics that have questions, taken from the subjects in turn
     * (Physics, Chemistry, Biology, Physics, …) so the free tests cover the whole syllabus.
     *
     * @return list<array<string, string|int>>
     */
    private function freeTests($subjects, $counts, int $limit): array
    {
        $queues = $subjects->map(fn (Subject $s) => $s->topics->filter(fn ($t) => ($counts[$t->id] ?? 0) > 0)->map(fn ($t) => [
            'subjectId' => (string) $s->id, 'subject' => $s->name, 'icon' => $s->icon,
            'topicId' => (string) $t->id, 'topic' => $t->name,
        ])->values()->all())->filter()->values()->all();

        $out = [];
        for ($round = 0; count($out) < $limit; $round++) {
            $added = false;
            foreach ($queues as $q) {
                if (isset($q[$round]) && count($out) < $limit) {
                    $out[] = $q[$round];
                    $added = true;
                }
            }
            if (! $added) {
                break;
            }
        }

        return $out;
    }

    private static function stage(int $level): string
    {
        return $level <= 5 ? 'Primary' : ($level <= 8 ? 'Middle school' : ($level <= 10 ? 'Secondary' : 'Senior secondary'));
    }
}
