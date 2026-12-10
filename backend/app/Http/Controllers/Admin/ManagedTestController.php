<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Test;
use App\Models\Topic;
use App\Services\Testing\CentralizedTestService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Super Admin / Test Manager CRUD for centralized tests:
 *  - Create draft tests, mix & organize questions from Question Bank
 *  - Edit unpublished tests, assign Free / Paid Plans, configure attempt limits & dates
 *  - Publish / Unpublish tests, monitor participation & test-wise rankings
 */
class ManagedTestController extends Controller
{
    public function __construct(private readonly CentralizedTestService $centralized) {}

    /** GET /admin/managed-tests */
    public function index(Request $request): JsonResponse
    {
        return $this->ok($this->centralized->adminList(
            status: $request->string('status')->toString() ?: null,
            accessType: $request->string('access_type')->toString() ?: null,
            level: $request->string('level')->toString() ?: null,
            search: trim($request->string('search')->toString()) ?: null,
        ));
    }

    /** GET /admin/managed-tests/meta — classes, exams, subjects, topics and active plans for test setup. */
    public function meta(): JsonResponse
    {
        return $this->ok([
            'classes' => SchoolClass::query()->where('is_active', true)->orderBy('level')->get(['id', 'name', 'level'])
                ->map(fn ($c) => ['id' => (string) $c->id, 'name' => $c->name, 'level' => $c->level])->values()->all(),
            'exams' => EntranceExam::query()->where('is_active', true)->orderBy('name')->get(['id', 'name', 'short_name'])
                ->map(fn ($e) => ['id' => (string) $e->id, 'name' => $e->short_name ?: $e->name])->values()->all(),
            'subjects' => Subject::query()->where('is_active', true)->orderBy('name')->get(['id', 'name', 'class_id', 'entrance_exam_id'])
                ->map(fn ($s) => [
                    'id' => (string) $s->id,
                    'name' => $s->name,
                    'classId' => $s->class_id ? (string) $s->class_id : null,
                    'examId' => $s->entrance_exam_id ? (string) $s->entrance_exam_id : null,
                ])->values()->all(),
            'topics' => Topic::query()->where('is_active', true)->orderBy('name')->get(['id', 'subject_id', 'name'])
                ->map(fn ($t) => ['id' => (string) $t->id, 'subjectId' => (string) $t->subject_id, 'name' => $t->name])->values()->all(),
            'plans' => Plan::query()->where('is_active', true)->with(['schoolClass:id,name', 'entranceExam:id,short_name'])
                ->orderBy('sort_order')->orderBy('price')->get()
                ->map(fn (Plan $p) => $p->toApi(false))->values()->all(),
        ]);
    }

    /** GET /admin/managed-tests/{test} */
    public function show(Test $test): JsonResponse
    {
        return $this->ok($this->centralized->adminShow($test));
    }

    /** GET /admin/managed-tests/{test}/preview — the test screen as students will see it (nothing is saved). */
    public function preview(Test $test): JsonResponse
    {
        return $this->ok($this->centralized->adminPreview($test));
    }

    /** POST /admin/managed-tests */
    public function store(Request $request): JsonResponse
    {
        $v = $this->validatePayload($request, creating: true);
        $test = $this->centralized->adminCreate($v, $request->user());

        return $this->ok($this->centralized->adminShow($test), 201);
    }

    /** PUT /admin/managed-tests/{test} */
    public function update(Request $request, Test $test): JsonResponse
    {
        $v = $this->validatePayload($request, creating: false);
        $updated = $this->centralized->adminUpdate($test, $v);

        return $this->ok($this->centralized->adminShow($updated));
    }

    /** POST /admin/managed-tests/{test}/publish */
    public function publish(Test $test): JsonResponse
    {
        $published = $this->centralized->publish($test);

        return $this->ok($this->centralized->adminShow($published));
    }

    /** POST /admin/managed-tests/{test}/unpublish */
    public function unpublish(Test $test): JsonResponse
    {
        $unpublished = $this->centralized->unpublish($test);

        return $this->ok($this->centralized->adminShow($unpublished));
    }

    /** DELETE /admin/managed-tests/{test} */
    public function destroy(Test $test): JsonResponse
    {
        if (! $test->is_admin_managed) {
            throw new ApiException(404, 'Managed test not found.', 'not_found');
        }
        if ($test->isPublished()) {
            throw new ApiException(422, 'Unpublish this test before deleting it.', 'test_is_published');
        }
        if ($test->attempts()->exists()) {
            throw new ApiException(422, 'This test already has student attempts and cannot be deleted. Keep it unpublished to preserve history.', 'test_has_attempts');
        }

        $test->delete();

        return response()->json(null, 204);
    }

    /** @return array<string, mixed> */
    private function validatePayload(Request $request, bool $creating): array
    {
        $req = $creating ? ['required'] : ['sometimes'];

        return $request->validate([
            'title' => [...$req, 'string', 'min:3', 'max:180'],
            'description' => ['nullable', 'string', 'max:2000'],
            'class_id' => ['nullable', 'integer', 'exists:classes,id'],
            'entrance_exam_id' => ['nullable', 'integer', 'exists:entrance_exams,id'],
            'subject_ids' => ['nullable', 'array'],
            'subject_ids.*' => ['integer', 'exists:subjects,id'],
            'topic_ids' => ['nullable', 'array'],
            'topic_ids.*' => ['integer', 'exists:topics,id'],
            'level' => [...$req, Rule::in(Test::LEVELS)],
            'access_type' => [...$req, Rule::in(Test::ACCESS_TYPES)],
            'max_attempts' => ['nullable', 'integer', 'min:1', 'max:100'],
            'total_questions' => ['nullable', 'integer', 'min:1', 'max:250'],
            'duration_minutes' => [...$req, 'integer', 'min:5', 'max:360'],
            'marks_per_question' => [...$req, 'integer', 'min:1', 'max:20'],
            'negative_marks' => ['nullable', 'integer', 'min:0', 'max:10'],
            'available_from' => ['nullable', 'date'],
            'available_until' => ['nullable', 'date', 'after_or_equal:available_from'],
            'question_ids' => ['nullable', 'array', 'max:250'],
            'question_ids.*' => ['integer', 'exists:questions,id'],
            'plan_ids' => ['nullable', 'array'],
            'plan_ids.*' => ['integer', 'exists:plans,id'],
        ]);
    }
}
