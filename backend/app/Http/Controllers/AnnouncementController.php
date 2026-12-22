<?php

namespace App\Http\Controllers;

use App\Models\Announcement;
use App\Services\Announcements\AnnouncementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Student side: the announcements under the bell and on the Announcements page (read-only). */
class AnnouncementController extends Controller
{
    public function __construct(private readonly AnnouncementService $announcements) {}

    /** GET /announcements?filter=all|unread&page=&perPage= — newest first, with the unread count. */
    public function index(Request $request): JsonResponse
    {
        $v = $request->validate([
            'filter' => ['nullable', 'in:all,unread'],
            'perPage' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);
        $user = $request->user();
        $page = $this->announcements->feedFor($user, ($v['filter'] ?? 'all') === 'unread', (int) ($v['perPage'] ?? 10));

        return response()->json([
            'data' => collect($page->items())->map(fn (Announcement $a) => $a->toStudentApi())->all(),
            'meta' => ['page' => $page->currentPage(), 'perPage' => $page->perPage(), 'total' => $page->total()],
            'unread' => $this->announcements->unreadCount($user),
        ]);
    }

    /** GET /announcements/unread-count — for the bell. */
    public function unreadCount(Request $request): JsonResponse
    {
        return $this->ok(['unread' => $this->announcements->unreadCount($request->user())]);
    }

    /** GET /announcements/{announcement} */
    public function show(Request $request, Announcement $announcement): JsonResponse
    {
        return $this->ok($this->announcements->findForStudent($announcement, $request->user())->toStudentApi());
    }

    /** POST /announcements/{announcement}/read */
    public function read(Request $request, Announcement $announcement): JsonResponse
    {
        // Only students' reads count (an admin looking at the page does not change the read stats).
        if (! $request->user()->isStaff()) {
            $this->announcements->markRead($announcement, $request->user());
        }

        return $this->ok(['unread' => $this->announcements->unreadCount($request->user())]);
    }

    /** POST /announcements/read-all */
    public function readAll(Request $request): JsonResponse
    {
        if (! $request->user()->isStaff()) {
            $this->announcements->markAllRead($request->user());
        }

        return $this->ok(['unread' => 0]);
    }
}
