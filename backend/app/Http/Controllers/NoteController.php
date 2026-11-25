<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Models\Note;
use App\Models\Subscription;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Student side: study notes of each class / exam, unlocked by its package. */
class NoteController extends Controller
{
    /**
     * GET /notes?category=class|entrance&ownerId=
     * Every class / exam that has notes (with whether the student's package unlocks it),
     * plus the notes of the chosen one (default: the first unlocked).
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $filter = $request->validate([
            'category' => ['nullable', 'in:class,entrance'],
            'ownerId' => ['nullable', 'integer'],
        ]);

        $packages = Subscription::query()->where('user_id', $user->id)->current()->get(['class_id', 'entrance_exam_id']);
        $classIds = $packages->pluck('class_id')->filter()->all();
        $examIds = $packages->pluck('entrance_exam_id')->filter()->all();

        $counts = Note::query()->active()->with('schoolClass:id,name,level', 'entranceExam:id,short_name')
            ->selectRaw('class_id, entrance_exam_id, COUNT(*) AS total, SUM(CASE WHEN is_free THEN 1 ELSE 0 END) AS free')
            ->groupBy('class_id', 'entrance_exam_id')->get();

        $owners = $counts->map(fn (Note $n) => [
            'category' => $n->class_id ? 'class' : 'entrance',
            'id' => (string) ($n->class_id ?? $n->entrance_exam_id),
            'name' => $n->class_id ? $n->schoolClass?->name : $n->entranceExam?->short_name,
            'level' => $n->schoolClass?->level,
            'total' => (int) $n->total,
            'free' => (int) $n->free,
            'unlocked' => $user->isStaff() || ($n->class_id ? in_array($n->class_id, $classIds) : in_array($n->entrance_exam_id, $examIds)),
        ])->sortBy([['unlocked', 'desc'], ['category', 'desc'], ['level', 'asc'], ['name', 'asc']])->values();

        $chosen = isset($filter['ownerId'], $filter['category'])
            ? $owners->first(fn ($o) => $o['category'] === $filter['category'] && $o['id'] === (string) $filter['ownerId'])
            : $owners->first();

        $notes = [];
        if ($chosen) {
            $notes = Note::query()->active()->with('subject:id,name', 'topic:id,name', 'schoolClass:id,name', 'entranceExam:id,short_name')
                ->where($chosen['category'] === 'class' ? 'class_id' : 'entrance_exam_id', $chosen['id'])
                ->orderBy('subject_id')->orderBy('display_order')->orderBy('id')->get()
                ->map(fn (Note $n) => $n->toApi($n->is_free || $chosen['unlocked']))->all();
        }

        return $this->ok(['owners' => $owners->all(), 'selected' => $chosen, 'notes' => $notes]);
    }

    /** GET /notes/{note} — full text (only when unlocked). */
    public function show(Request $request, Note $note): JsonResponse
    {
        abort_unless($note->is_active || $request->user()->isStaff(), 404);
        $note->load('subject:id,name', 'topic:id,name', 'schoolClass:id,name', 'entranceExam:id,short_name');

        return $this->ok($note->toApi($note->isUnlockedFor($request->user()), withBody: true));
    }

    /** GET /notes/{note}/file — the PDF, for a student whose package covers it. */
    public function file(Request $request, Note $note): StreamedResponse
    {
        abort_unless(($note->is_active || $request->user()->isStaff()) && $note->file_path, 404);
        if (! $note->isUnlockedFor($request->user())) {
            throw new ApiException(402, 'Get the package to open these notes.', 'subscription_required');
        }
        abort_unless(Storage::disk('local')->exists($note->file_path), 404);

        return Storage::disk('local')->response($note->file_path, $note->file_name ?? 'notes.pdf', ['Content-Type' => 'application/pdf', 'Cache-Control' => 'private, no-store']);
    }
}
