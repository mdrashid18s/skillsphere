<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\QuestionType;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Settings → Question Types: the two kinds of question (single correct, multiple correct), how many
 * questions each has, and how a multiple-correct answer is marked.
 */
class QuestionTypeController extends Controller
{
    /** GET /admin/question-types → [{ value, name, shortName, description, minCorrect, maxCorrect, multiple, markingScheme, active, questions }] */
    public function index(): JsonResponse
    {
        return $this->ok(self::all());
    }

    /**
     * PUT /admin/question-types/{key} { description?, markingScheme?, active? } — the marking scheme only for
     * multiple correct (single correct is always right = full marks, wrong = minus). Single correct can't be
     * switched off. Takes effect for tests submitted from now on; results already out don't change.
     */
    public function update(Request $request, string $key): JsonResponse
    {
        $type = QuestionType::query()->where('key', $key)->first() ?? throw new ApiException(404, 'Question type not found.', 'not_found');
        $data = $request->validate([
            'description' => ['sometimes', 'nullable', 'string', 'max:300'],
            'markingScheme' => ['sometimes', 'string', Rule::in($type->isMultiple() ? QuestionType::MULTIPLE_SCHEMES : [QuestionType::SCHEME_STANDARD])],
            'active' => ['sometimes', 'boolean'],
        ], [
            'markingScheme.in' => $type->isMultiple() ? 'Choose one of the marking rules.' : 'Single correct questions are always marked right = full marks, wrong = minus.',
        ]);
        if ($type->key === QuestionType::SINGLE && array_key_exists('active', $data) && ! $data['active']) {
            throw new ApiException(422, 'Single correct questions can’t be switched off.', 'type_required');
        }

        $type->fill(array_filter([
            'description' => array_key_exists('description', $data) ? (trim((string) $data['description']) ?: null) : null,
            'marking_scheme' => $data['markingScheme'] ?? null,
            'is_active' => $data['active'] ?? null,
        ], fn ($v, $k) => $v !== null || ($k === 'description' && array_key_exists('description', $data)), ARRAY_FILTER_USE_BOTH))->save();

        return $this->ok(collect(self::all())->firstWhere('value', $type->key));
    }

    /** @return list<array<string, mixed>> */
    public static function all(): array
    {
        $counts = DB::table('questions')->whereNull('deleted_at')->selectRaw('question_type_id, COUNT(*) AS n')->groupBy('question_type_id')->pluck('n', 'question_type_id');

        return QuestionType::ordered()->map(fn (QuestionType $t) => $t->toApi((int) ($counts[$t->id] ?? 0)))->values()->all();
    }
}
