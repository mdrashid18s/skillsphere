<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Controllers\PublicCatalogController;
use App\Http\Requests\Admin\ImportQuestionsRequest;
use App\Http\Requests\Admin\QuestionRequest;
use App\Models\Question;
use App\Services\Testing\QuestionBankService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/** Super admin and content team manage the question bank. */
class QuestionController extends Controller
{
    public function __construct(private readonly QuestionBankService $bank) {}

    /** GET /admin/questions?subject_id=&difficulty=&status=&search=&page= */
    public function index(Request $request): JsonResponse
    {
        $page = Question::query()
            ->with(['options', 'subject', 'topic', 'schoolClass', 'entranceExam'])
            ->withCount(['reports as open_reports_count' => fn ($q) => $q->where('status', 'open')])
            ->when($request->boolean('reported'), fn ($q) => $q->whereHas('reports', fn ($r) => $r->where('status', 'open')))
            ->when($request->integer('subject_id'), fn ($q, $v) => $q->where('subject_id', $v))
            ->when($request->string('difficulty')->toString(), fn ($q, $v) => $q->where('difficulty', $v))
            ->when($request->string('status')->toString(), fn ($q, $v) => $q->where('status', $v))
            ->when($request->integer('id'), fn ($q, $v) => $q->whereKey($v))
            ->when($request->string('source')->toString(), fn ($q, $v) => $q->where('source', $v))
            ->when($request->integer('class_id'), fn ($q, $v) => $q->where('class_id', $v))
            ->when($request->integer('exam_id'), fn ($q, $v) => $q->where('entrance_exam_id', $v))
            ->when($request->string('missing')->toString() === 'hindi', fn ($q) => $q->where(fn ($w) => $w->whereNull('text_hi')->orWhere('text_hi', '')))
            ->when($request->string('missing')->toString() === 'explanation', fn ($q) => $q->where(fn ($w) => $w->whereNull('explanation')->orWhere('explanation', '')))
            ->when(trim($request->string('search')->toString()), fn ($q, $v) => $this->search($q, $v))
            ->latest('updated_at')
            ->paginate(min(100, $request->integer('per_page', 50)));

        return response()->json([
            'data' => collect($page->items())->map(fn ($q) => $this->bank->present($q)),
            'meta' => ['page' => $page->currentPage(), 'perPage' => $page->perPage(), 'total' => $page->total()],
        ]);
    }

    /**
     * Text search. On MySQL / MariaDB the full-text index first narrows the rows to those containing every
     * word (3+ letters, prefix match); the LIKE then keeps only rows with the exact text typed, so the
     * result is the same as a plain LIKE, just without scanning the whole table.
     */
    private function search(Builder $query, string $text): Builder
    {
        $words = collect(preg_split('/[^\pL\pN]+/u', mb_strtolower($text)) ?: [])
            ->filter(fn ($w) => mb_strlen($w) >= 3 && ! in_array($w, self::STOPWORDS, true))
            ->unique()->take(8)->values();

        if ($words->isNotEmpty() && in_array($query->getConnection()->getDriverName(), ['mysql', 'mariadb'], true)) {
            $query->whereFullText('text', $words->map(fn ($w) => '+'.$w.'*')->implode(' '), ['mode' => 'boolean']);
        }

        return $query->where('text', 'like', '%'.addcslashes($text, '%_\\').'%');
    }

    /** InnoDB's default stopwords: ignored by the full-text index, so never required in a search. */
    private const STOPWORDS = ['about', 'are', 'com', 'for', 'from', 'how', 'that', 'the', 'this', 'was', 'what', 'when', 'where', 'who', 'will', 'with', 'und', 'www'];

    public function store(QuestionRequest $request): JsonResponse
    {
        $saved = $this->bank->present($this->bank->save($request->validated(), null, $request->user()->id));
        $this->flushCaches();

        return $this->ok($saved, 201);
    }

    public function update(QuestionRequest $request, Question $question): JsonResponse
    {
        $saved = $this->bank->present($this->bank->save($request->validated(), $question));
        $this->flushCaches();

        return $this->ok($saved);
    }

    /** PUT /admin/questions/{question}/status { status: active|draft|retired } */
    public function updateStatus(Request $request, Question $question): JsonResponse
    {
        $status = $request->validate(['status' => ['required', 'in:active,draft,retired']])['status'];
        $question->forceFill(['status' => $status])->save();
        $this->flushCaches();

        return $this->ok(['id' => (string) $question->id, 'status' => $question->status]);
    }

    /** Soft delete – past attempts keep referencing the question for result history. */
    public function destroy(Question $question): JsonResponse
    {
        $question->delete();
        $this->flushCaches();

        return response()->json(null, 204);
    }

    /** POST /admin/questions/{question}/image (multipart: image) — a diagram or photo shown above the options. */
    public function uploadImage(Request $request, Question $question): JsonResponse
    {
        $request->validate(
            ['image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:4096']],
            ['image.max' => 'The image must be 4 MB or smaller.'],
        );
        if ($question->image_path) {
            Storage::disk('public')->delete($question->image_path);
        }
        $question->update(['image_path' => $request->file('image')->store('questions', 'public')]);

        return $this->ok($this->bank->present($question->fresh()));
    }

    /** DELETE /admin/questions/{question}/image */
    public function deleteImage(Question $question): JsonResponse
    {
        if ($question->image_path) {
            Storage::disk('public')->delete($question->image_path);
            $question->update(['image_path' => null]);
        }

        return $this->ok($this->bank->present($question->fresh()));
    }

    /** POST /admin/questions/{question}/options/{label}/image (multipart: image) — an image as the answer option A–D. */
    public function uploadOptionImage(Request $request, Question $question, string $label): JsonResponse
    {
        $request->validate(
            ['image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:4096']],
            ['image.max' => 'The image must be 4 MB or smaller.'],
        );
        $option = $question->options()->where('label', $label)->firstOrFail();
        if ($option->image_path) {
            Storage::disk('public')->delete($option->image_path);
        }
        $option->update(['image_path' => $request->file('image')->store('questions/options', 'public')]);

        return $this->ok($this->bank->present($question->fresh()));
    }

    /** DELETE /admin/questions/{question}/options/{label}/image */
    public function deleteOptionImage(Question $question, string $label): JsonResponse
    {
        $option = $question->options()->where('label', $label)->firstOrFail();
        if ($option->image_path) {
            Storage::disk('public')->delete($option->image_path);
            $option->update(['image_path' => null]);
        }

        return $this->ok($this->bank->present($question->fresh()));
    }

    /** POST /admin/questions/import (multipart: file) */
    public function import(ImportQuestionsRequest $request): JsonResponse
    {
        $res = $this->bank->import($request->file('file'), $request->user()->id);
        $this->flushCaches();

        return $this->ok($res);
    }

    private function flushCaches(): void
    {
        AdminController::flushAnalyticsCache();
        PublicCatalogController::flushCache();
    }
}
