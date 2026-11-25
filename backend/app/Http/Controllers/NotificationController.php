<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;

/** The bell in the student portal: latest messages and how many are unread. */
class NotificationController extends Controller
{
    /** GET /notifications */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        return $this->ok([
            'unread' => $user->unreadNotifications()->count(),
            'items' => $user->notifications()->latest()->limit(30)->get()->map(fn (DatabaseNotification $n) => [
                'id' => $n->id,
                'kind' => $n->data['kind'] ?? 'info',
                'title' => $n->data['title'] ?? '',
                'body' => $n->data['body'] ?? '',
                'link' => $n->data['link'] ?? null,
                'read' => $n->read_at !== null,
                'at' => $n->created_at?->toIso8601String(),
            ])->all(),
        ]);
    }

    /** POST /notifications/read { id? } — one message, or all when no id. */
    public function read(Request $request): JsonResponse
    {
        $id = $request->validate(['id' => ['nullable', 'string', 'max:64']])['id'] ?? null;
        $request->user()->unreadNotifications()->when($id, fn ($q) => $q->whereKey($id))->update(['read_at' => now()]);

        return $this->ok(['unread' => $request->user()->unreadNotifications()->count()]);
    }
}
