<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AnnouncementRequest;
use App\Models\Announcement;
use App\Services\Announcements\AnnouncementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Admin panel: write, publish, schedule, take down and delete announcements for students. */
class AnnouncementController extends Controller
{
    public function __construct(private readonly AnnouncementService $announcements) {}

    /** GET /admin/announcements?state=&priority=&q=&page=&perPage= — the list, its counts and the stats cards. */
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'state' => ['nullable', Rule::in(AnnouncementService::STATES)],
            'priority' => ['nullable', Rule::in(Announcement::PRIORITIES)],
            'q' => ['nullable', 'string', 'max:100'],
            'perPage' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);
        $page = $this->announcements->adminList($filters);

        return response()->json([
            'data' => collect($page->items())->map(fn (Announcement $a) => $a->toAdminApi())->all(),
            'meta' => ['page' => $page->currentPage(), 'perPage' => $page->perPage(), 'total' => $page->total()],
            'stats' => $this->announcements->stats(),
        ]);
    }

    /** GET /admin/announcements/audiences → { classes: [{ id, name, isActive }], exams: [...] } for the School / Entrance dropdowns. */
    public function audiences(): JsonResponse
    {
        return $this->ok($this->announcements->audiences());
    }

    /** GET /admin/announcements/{announcement} */
    public function show(Announcement $announcement): JsonResponse
    {
        return $this->ok($this->fresh($announcement));
    }

    /** POST /admin/announcements { title, content, priority, audience: all|class|entrance, classId?, examId?, action: draft|publish, publishAt?, expiresAt? } */
    public function store(AnnouncementRequest $request): JsonResponse
    {
        $announcement = $this->announcements->create($request->validated(), $request->user());

        return $this->ok($this->fresh($announcement), 201);
    }

    /** PUT /admin/announcements/{announcement} — same body as store. */
    public function update(AnnouncementRequest $request, Announcement $announcement): JsonResponse
    {
        return $this->ok($this->fresh($this->announcements->update($announcement, $request->validated(), $request->user())));
    }

    /** POST /admin/announcements/{announcement}/image (multipart: image) — a photo shown in full on the announcement's page. */
    public function uploadImage(Request $request, Announcement $announcement): JsonResponse
    {
        $request->validate(
            ['image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:5120']],
            ['image.required' => 'Choose a photo.', 'image.image' => 'Use a JPG, PNG, WebP or GIF photo.', 'image.mimes' => 'Use a JPG, PNG, WebP or GIF photo.', 'image.max' => 'The photo must be 5 MB or smaller.'],
        );

        return $this->ok($this->fresh($this->announcements->setImage($announcement, $request->file('image'), $request->user())));
    }

    /** DELETE /admin/announcements/{announcement}/image */
    public function deleteImage(Request $request, Announcement $announcement): JsonResponse
    {
        return $this->ok($this->fresh($this->announcements->removeImage($announcement, $request->user())));
    }

    /** POST /admin/announcements/{announcement}/publish */
    public function publish(Request $request, Announcement $announcement): JsonResponse
    {
        return $this->ok($this->fresh($this->announcements->publish($announcement, $request->user())));
    }

    /** POST /admin/announcements/{announcement}/unpublish */
    public function unpublish(Request $request, Announcement $announcement): JsonResponse
    {
        return $this->ok($this->fresh($this->announcements->unpublish($announcement, $request->user())));
    }

    /** DELETE /admin/announcements/{announcement} */
    public function destroy(Announcement $announcement): JsonResponse
    {
        $this->announcements->delete($announcement);

        return response()->json(null, 204);
    }

    /** @return array<string, mixed> */
    private function fresh(Announcement $announcement): array
    {
        return $announcement->load('author:id,name', 'editor:id,name', 'schoolClass:id,name', 'exam:id,name,short_name')->loadCount('reads')->toAdminApi();
    }
}
