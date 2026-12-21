<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\CatalogItemRequest;
use App\Http\Requests\Admin\CourseTestRulesRequest;
use App\Http\Requests\Admin\TestRulesRequest;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Services\Catalog\CatalogManagementService;
use App\Services\Testing\TestRules;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** /admin/catalog/* and /admin/test-rules */
class CatalogController extends Controller
{
    public function __construct(private readonly CatalogManagementService $catalog) {}

    /** GET /admin/catalog */
    public function index(): JsonResponse
    {
        return $this->ok($this->catalog->overview());
    }

    /** POST /admin/catalog/{type} */
    public function store(CatalogItemRequest $request, string $type): JsonResponse
    {
        return $this->ok($this->catalog->save($type, $request->validated()), 201);
    }

    /** PUT /admin/catalog/{type}/{id} */
    public function update(CatalogItemRequest $request, string $type, int $id): JsonResponse
    {
        return $this->ok($this->catalog->save($type, $request->validated(), $id));
    }

    /** PUT /admin/catalog/{type}/{id}/status { isActive } — Active / Inactive in one click. */
    public function updateStatus(Request $request, string $type, int $id): JsonResponse
    {
        $data = $request->validate(['isActive' => ['required', 'boolean']]);

        return $this->ok($this->catalog->setActive($type, $id, (bool) $data['isActive']));
    }

    /** DELETE /admin/catalog/{type}/{id} */
    public function destroy(Request $request, string $type, int $id): JsonResponse
    {
        return $this->ok($this->catalog->delete($type, $id));
    }

    /** GET /admin/test-rules — global rules, full mock test settings and every course's override. */
    public function testRules(TestRules $rules): JsonResponse
    {
        return $this->ok($rules->adminApi());
    }

    /** PUT /admin/test-rules */
    public function updateTestRules(TestRulesRequest $request, TestRules $rules): JsonResponse
    {
        return $this->ok($rules->update($request->validated(), $request->user()->id));
    }

    /** PUT /admin/test-rules/courses/{type}/{id} — type: class | exam. Empty values remove the override. */
    public function updateCourseTestRules(CourseTestRulesRequest $request, TestRules $rules, string $type, int $id): JsonResponse
    {
        $exists = $type === 'class' ? SchoolClass::query()->whereKey($id)->exists() : EntranceExam::query()->whereKey($id)->exists();
        abort_unless($exists, 404);

        return $this->ok($rules->updateCourse($type, $id, $request->validated(), $request->user()->id));
    }
}
