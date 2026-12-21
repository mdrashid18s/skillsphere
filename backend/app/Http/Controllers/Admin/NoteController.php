<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Note;
use App\Models\Subject;
use App\Models\Topic;
use App\Models\User;
use App\Notifications\StudentMessage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/** Super admin: study notes (text and/or PDF) per class or entrance exam. */
class NoteController extends Controller
{
    /** GET /admin/notes?category=&ownerId=&q= */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate(['category' => ['nullable', 'in:class,entrance'], 'ownerId' => ['nullable', 'integer'], 'q' => ['nullable', 'string', 'max:80']]);

        $notes = Note::query()->with('subject:id,name', 'topic:id,name', 'schoolClass:id,name', 'entranceExam:id,short_name')
            ->when($f['category'] ?? null, fn ($q, $c) => $c === 'class' ? $q->whereNotNull('class_id') : $q->whereNotNull('entrance_exam_id'))
            ->when(isset($f['ownerId'], $f['category']), fn ($q) => $q->where($f['category'] === 'class' ? 'class_id' : 'entrance_exam_id', $f['ownerId']))
            ->when($f['q'] ?? null, fn ($q, $s) => $q->where('title', 'like', '%'.addcslashes($s, '%_\\').'%'))
            ->orderBy('class_id')->orderBy('entrance_exam_id')->orderBy('subject_id')->orderBy('display_order')->orderBy('id')
            ->limit(500)->get();

        return $this->ok($notes->map(fn (Note $n) => $n->toApi(true, withBody: true))->all());
    }

    /** POST /admin/notes (multipart: file = PDF) */
    public function store(Request $request): JsonResponse
    {
        $note = new Note(['created_by' => $request->user()->id]);
        $this->save($request, $note);
        $this->announce($note);

        return $this->ok($note->fresh(['subject', 'topic', 'schoolClass', 'entranceExam'])->toApi(true, withBody: true), 201);
    }

    /** Tell students who have this class / exam package that new notes are there. */
    private function announce(Note $note): void
    {
        if (! $note->is_active) {
            return;
        }
        $note->loadMissing('schoolClass', 'entranceExam');
        $owner = $note->ownerName();
        User::query()
            ->whereHas('subscriptions', fn ($q) => $q->current()->when($note->class_id, fn ($w) => $w->where('class_id', $note->class_id), fn ($w) => $w->where('entrance_exam_id', $note->entrance_exam_id)))
            ->chunkById(200, fn ($students) => $students->each(fn (User $s) => $s->notify(new StudentMessage('notes', "New {$owner} notes: {$note->title}", 'Open them on your Notes page.', '/notes'))));
    }

    /** POST /admin/notes/{note} (multipart, so a new PDF can be sent) */
    public function update(Request $request, Note $note): JsonResponse
    {
        $this->save($request, $note);

        return $this->ok($note->fresh(['subject', 'topic', 'schoolClass', 'entranceExam'])->toApi(true, withBody: true));
    }

    /** PUT /admin/notes/{note}/status { isActive: bool } */
    public function updateStatus(Request $request, Note $note): JsonResponse
    {
        $isActive = $request->validate(['isActive' => ['required', 'boolean']])['isActive'];
        $note->forceFill(['is_active' => $isActive])->save();

        return $this->ok(['id' => (string) $note->id, 'isActive' => (bool) $note->is_active]);
    }

    /** DELETE /admin/notes/{note} */
    public function destroy(Note $note): JsonResponse
    {
        if ($note->file_path) {
            Storage::disk('local')->delete($note->file_path);
        }
        $note->delete();

        return response()->json(null, 204);
    }

    private function save(Request $request, Note $note): void
    {
        $v = $request->validate([
            'category' => ['required', 'in:class,entrance'],
            'classId' => ['nullable', 'required_if:category,class', 'integer', 'exists:classes,id'],
            'examId' => ['nullable', 'required_if:category,entrance', 'integer', 'exists:entrance_exams,id'],
            'subjectId' => ['nullable', 'integer', 'exists:subjects,id'],
            'topicId' => ['nullable', 'integer', 'exists:topics,id'],
            'title' => ['required', 'string', 'min:2', 'max:160'],
            'body' => ['nullable', 'string', 'max:100000'],
            'file' => ['nullable', 'file', 'mimes:pdf', 'max:20480'],
            'removeFile' => ['nullable', 'boolean'],
            'isFree' => ['nullable', 'boolean'],
            'isActive' => ['nullable', 'boolean'],
            'displayOrder' => ['nullable', 'integer', 'min:0', 'max:9999'],
        ], ['file.mimes' => 'Upload a PDF file.', 'file.max' => 'The PDF must be 20 MB or smaller.']);

        $isClass = $v['category'] === 'class';
        $ownerColumn = $isClass ? 'class_id' : 'entrance_exam_id';
        $ownerId = (int) ($isClass ? $v['classId'] : $v['examId']);

        // The subject must belong to the chosen class / exam, and the topic to the subject.
        $subject = isset($v['subjectId']) ? Subject::query()->find($v['subjectId']) : null;
        if ($subject && (int) $subject->{$ownerColumn} !== $ownerId) {
            throw ValidationException::withMessages(['subjectId' => 'This subject belongs to another class or exam.']);
        }
        $topic = isset($v['topicId']) ? Topic::query()->find($v['topicId']) : null;
        if ($topic && (! $subject || $topic->subject_id !== $subject->id)) {
            throw ValidationException::withMessages(['topicId' => 'This topic belongs to another subject.']);
        }

        $hasFile = $request->hasFile('file') || ($note->file_path && ! $request->boolean('removeFile'));
        if (blank($v['body'] ?? null) && ! $hasFile) {
            throw ValidationException::withMessages(['body' => 'Write the notes or upload a PDF.']);
        }

        $note->fill([
            'class_id' => $isClass ? $ownerId : null,
            'entrance_exam_id' => $isClass ? null : $ownerId,
            'subject_id' => $subject?->id,
            'topic_id' => $topic?->id,
            'title' => trim($v['title']),
            'body' => filled($v['body'] ?? null) ? $v['body'] : null,
            'is_free' => $request->boolean('isFree'),
            'is_active' => $request->has('isActive') ? $request->boolean('isActive') : true,
            'display_order' => $v['displayOrder'] ?? 0,
        ]);

        if ($request->hasFile('file') || $request->boolean('removeFile')) {
            if ($note->file_path) {
                Storage::disk('local')->delete($note->file_path);
            }
            $note->fill(['file_path' => null, 'file_name' => null, 'file_size' => null]);
        }
        if ($request->hasFile('file')) {
            /** @var UploadedFile $file */
            $file = $request->file('file');
            $note->fill([
                'file_path' => $file->store('notes', 'local'),
                'file_name' => mb_substr($file->getClientOriginalName(), 0, 160),
                'file_size' => $file->getSize(),
            ]);
        }

        $note->save();
    }
}
