<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Http\Resources\SessionResource;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\User;
use App\Services\Scoring\ProgressService;
use App\Support\Section;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * My Profile → course switch: the courses a student has (a bought package, the class / exam in the
 * profile, or tests taken) and which one the portal shows (dashboard, performance, tests).
 */
class ProfileCourseController extends Controller
{
    public function __construct(private readonly ProgressService $progress) {}

    /** GET /profile/courses → [{ category, id, name, package, tests, active }] */
    public function index(Request $request): JsonResponse
    {
        return $this->ok($this->courses($request->user()));
    }

    /** PUT /profile/course { category: class|entrance, id } — show this course across the portal. */
    public function switch(Request $request): JsonResponse
    {
        $user = $request->user();
        $v = $request->validate([
            'category' => ['required', Rule::in(['class', 'entrance'])],
            'id' => ['required', 'integer'],
        ]);
        $mine = collect($this->courses($user))->first(fn ($c) => $c['category'] === $v['category'] && (int) $c['id'] === (int) $v['id']);
        if ($mine === null) {
            throw new ApiException(422, 'Choose one of your own courses.', 'validation_failed', ['id' => ['Choose one of your own courses.']]);
        }

        $user->profile()->updateOrCreate(['user_id' => $user->id], $v['category'] === 'class'
            ? ['current_class' => SchoolClass::query()->whereKey($v['id'])->value('level'), 'active_track' => 'class']
            : ['target_exam' => EntranceExam::query()->whereKey($v['id'])->value('short_name'), 'active_track' => 'exam']);

        $fresh = $user->fresh('profile');

        return $this->ok([
            'session' => (new SessionResource($fresh, null))->resolve($request),
            'courses' => $this->courses($fresh),
        ]);
    }

    /**
     * The student's courses: bought packages (still running), the class and exam in the profile, and
     * courses with tests taken. Classes first (by level), then exams.
     *
     * @return list<array{category: string, id: string, name: string, package: bool, tests: int, active: bool}>
     */
    private function courses(User $user): array
    {
        $p = $user->profile()->first();
        $user->setRelation('profile', $p);
        $packages = Subscription::query()->where('user_id', $user->id)->current()->get(['class_id', 'entrance_exam_id']);
        $tests = DB::table('test_results')->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->where('test_results.user_id', $user->id)
            ->selectRaw('tests.class_id, tests.entrance_exam_id, count(*) as n')
            ->groupBy('tests.class_id', 'tests.entrance_exam_id')->get();

        $classIds = $packages->pluck('class_id')->merge($tests->pluck('class_id'))
            ->push($p?->current_class ? SchoolClass::query()->where('level', $p->current_class)->value('id') : null)
            ->filter()->unique();
        $examIds = $packages->pluck('entrance_exam_id')->merge($tests->pluck('entrance_exam_id'))
            ->push($p?->target_exam ? EntranceExam::query()->where('short_name', $p->target_exam)->orWhere('name', $p->target_exam)->value('id') : null)
            ->filter()->unique();

        $active = $this->progress->courseFor($user);
        $row = fn (bool $isClass, int $id, string $name) => [
            'category' => $isClass ? 'class' : 'entrance',
            'id' => (string) $id,
            'name' => $name,
            'package' => $packages->contains($isClass ? 'class_id' : 'entrance_exam_id', $id),
            'tests' => (int) $tests->where($isClass ? 'class_id' : 'entrance_exam_id', $id)->sum('n'),
            'active' => $active !== null && $active[0] === $isClass && $active[1] === $id,
        ];

        // The Classes site lists (and switches between) classes only, the Entrance site exams only.
        $section = Section::for($user);

        return [
            ...($section === Section::ENTRANCE ? [] : SchoolClass::query()->whereIn('id', $classIds)->orderBy('level')->get()->map(fn ($c) => $row(true, $c->id, $c->name))->all()),
            ...($section === Section::CLASSES ? [] : EntranceExam::query()->whereIn('id', $examIds)->orderBy('id')->get()->map(fn ($e) => $row(false, $e->id, $e->short_name))->all()),
        ];
    }
}
