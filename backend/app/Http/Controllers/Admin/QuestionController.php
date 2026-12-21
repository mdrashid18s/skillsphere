<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Controllers\PublicCatalogController;
use App\Http\Requests\Admin\ImportQuestionsRequest;
use App\Http\Requests\Admin\QuestionRequest;
use App\Models\Question;
use App\Models\QuestionType;
use App\Services\Testing\Import\ImportTemplates;
use App\Services\Testing\Import\QuestionImporter;
use App\Services\Testing\QuestionBankService;
use App\Services\Testing\ReviewAssigner;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;

/** Super admin and content team manage the question bank. */
class QuestionController extends Controller
{
    public function __construct(private readonly QuestionBankService $bank) {}

    /** GET /admin/questions?subject_id=&difficulty=&status=&type=single_correct|multiple_correct&search=&page= */
    public function index(Request $request): JsonResponse
    {
        $page = Question::query()
            ->with(['options', 'subject', 'topic', 'schoolClass', 'entranceExam', 'author:id,name', 'reviewer:id,name'])
            ->withCount(['reports as open_reports_count' => fn ($q) => $q->where('status', 'open')])
            ->when($request->boolean('reported'), fn ($q) => $q->whereHas('reports', fn ($r) => $r->where('status', 'open')))
            ->when($request->integer('subject_id'), fn ($q, $v) => $q->where('subject_id', $v))
            ->when($request->string('difficulty')->toString(), fn ($q, $v) => $q->where('difficulty', $v))
            ->when($request->string('status')->toString(), fn ($q, $v) => $q->where('status', $v))
            // One question for the editor: with whether it was used in a test (then its number of options is fixed).
            ->when($request->integer('id'), fn ($q, $v) => $q->whereKey($v)->withUsage())
            ->when($request->string('source')->toString(), fn ($q, $v) => $q->where('source', $v))
            ->when($request->string('type')->toString(), fn ($q, $v) => $q->where('question_type_id', QuestionType::idFor($v)))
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

    /**
     * PUT /admin/questions/{question}/status { status: active|retired|review|draft }
     * retired: take it out of tests. active: switch a published question back on — only if a reviewer
     * published it and it has not been edited since. review: send a draft / not-published question for review.
     */
    public function updateStatus(Request $request, Question $question): JsonResponse
    {
        $status = $request->validate(['status' => ['required', 'in:active,draft,retired,review']])['status'];
        if ($status === Question::STATUS_ACTIVE && $question->needs_review) {
            throw new ApiException(422, 'Only a reviewer can publish this question. Send it for review.', 'needs_review');
        }
        $question->forceFill(['status' => $status] + ($status === Question::STATUS_REVIEW ? ['submitted_at' => now(), 'review_note' => null] : []))->save();
        app(ReviewAssigner::class)->assign($question);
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

    /**
     * POST /admin/questions/media (multipart: image) — an image placed inside the rich text of a question,
     * an option or the explanation. Returns its address for the editor; the HTML saved with the question
     * refers to it.
     */
    public function uploadMedia(Request $request): JsonResponse
    {
        $request->validate(
            ['image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'max:4096']],
            ['image.max' => 'The image must be 4 MB or smaller.', 'image.mimes' => 'Use a JPG, PNG, WebP or GIF image.'],
        );
        $path = $request->file('image')->store('questions/inline', 'public');

        return $this->ok(['url' => Storage::disk('public')->url($path)], 201);
    }

    /** POST /admin/questions/{question}/options/{label}/image (multipart: image) — an image as the answer option A–F. */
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

    /**
     * POST /admin/questions/import/check (multipart: file) — reads and checks every question of a CSV or
     * Word file without saving anything: the counts, a summary, a preview and every error with its fix.
     */
    public function checkImport(ImportQuestionsRequest $request, QuestionImporter $importer): JsonResponse
    {
        return $this->ok($importer->check($request->file('file'))['report']);
    }

    /**
     * POST /admin/questions/import (multipart: file, checksum?, status?) — imports every question of the
     * file in one transaction, or none: 422 import_invalid when any question has an error.
     */
    public function import(ImportQuestionsRequest $request, QuestionImporter $importer): JsonResponse
    {
        $res = $importer->import(
            $request->file('file'),
            $request->user()->id,
            $request->input('status') ?: 'draft',
            $request->input('checksum'),
        );
        $this->flushCaches();

        return $this->ok($res, 201);
    }

    /**
     * GET /admin/questions/import/template/{format}?course=class:12|exam:3 — Question_Bank_Import_Template.csv
     * or .docx, with the catalog (course → subject → topics) of every course, or of the one given.
     */
    public function importTemplate(Request $request, string $format, ImportTemplates $templates): Response
    {
        $course = $request->validate(['course' => ['nullable', 'regex:/^(class|exam):\d+$/']])['course'] ?? null;
        $name = $templates->courseName($course);
        if ($course && $name === null) {
            throw new ApiException(404, 'That course was not found.', 'not_found');
        }
        [$body, $type] = $format === 'docx'
            ? [$templates->docx(null, true, $course), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
            : [$templates->csv(null, true, $course), 'text/csv; charset=UTF-8'];
        $suffix = $name ? '_'.trim((string) preg_replace('/[^A-Za-z0-9]+/', '_', $name), '_') : '';

        return response($body, 200, [
            'Content-Type' => $type,
            'Content-Disposition' => 'attachment; filename="Question_Bank_Import_Template'.$suffix.'.'.$format.'"',
            'Cache-Control' => 'no-store',
        ]);
    }

    private function flushCaches(): void
    {
        AdminController::flushAnalyticsCache();
        PublicCatalogController::flushCache();
    }
}
