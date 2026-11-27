<?php

namespace App\Services\Catalog;

use App\Exceptions\ApiException;
use App\Models\Board;
use App\Models\Category;
use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Subtopic;
use App\Models\Test;
use App\Models\Topic;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Admin management of the catalog: classes, boards, entrance exams, subjects, topics, subtopics.
 * Items that questions or tests still reference cannot be deleted (409 in_use).
 */
class CatalogManagementService
{
    public const TYPES = ['classes', 'boards', 'exams', 'subjects', 'topics', 'subtopics'];

    /** Everything the admin catalog screen needs, in one payload. */
    public function overview(): array
    {
        $qBy = fn (string $col) => Question::query()->whereNotNull($col)->groupBy($col)->selectRaw("{$col} AS k, COUNT(*) AS n")->pluck('n', 'k');
        $byClass = $qBy('class_id');
        $byExam = $qBy('entrance_exam_id');
        $bySubject = $qBy('subject_id');
        $byTopic = $qBy('topic_id');
        $bySubtopic = $qBy('subtopic_id');

        return [
            'classes' => SchoolClass::query()->with('subjects:id,class_id')->orderBy('level')->get()->map(fn (SchoolClass $c) => $this->presentClass($c, (int) ($byClass[$c->id] ?? 0)))->values(),
            'boards' => Board::query()->orderBy('name')->get()->map(fn (Board $b) => $this->presentBoard($b))->values(),
            'exams' => EntranceExam::query()->with('subjects:id,entrance_exam_id')->orderBy('id')->get()->map(fn (EntranceExam $e) => $this->presentExam($e, (int) ($byExam[$e->id] ?? 0)))->values(),
            // Subjects are owned by one class or one exam; each has its own topics → subtopics.
            'subjects' => Subject::query()->with(['topics.subtopics', 'schoolClass', 'entranceExam'])->orderBy('display_order')->orderBy('id')->get()->map(fn (Subject $s) => [
                'id' => (string) $s->id,
                'name' => $s->name,
                'icon' => $s->icon,
                'description' => $s->description,
                'isActive' => $s->is_active,
                'displayOrder' => $s->display_order,
                'category' => $s->class_id ? Category::CLASS_WISE : Category::ENTRANCE,
                'classId' => $s->class_id ? (string) $s->class_id : null,
                'examId' => $s->entrance_exam_id ? (string) $s->entrance_exam_id : null,
                'ownerName' => $s->ownerName(),
                'questionCount' => (int) ($bySubject[$s->id] ?? 0),
                'topics' => $s->topics->map(fn (Topic $t) => [
                    'id' => (string) $t->id,
                    'name' => $t->name,
                    'description' => $t->description,
                    'isActive' => $t->is_active,
                    'sortOrder' => $t->sort_order,
                    'questionCount' => (int) ($byTopic[$t->id] ?? 0),
                    'subtopics' => $t->subtopics->map(fn (Subtopic $st) => [
                        'id' => (string) $st->id,
                        'name' => $st->name,
                        'description' => $st->description,
                        'isActive' => $st->is_active,
                        'sortOrder' => $st->sort_order,
                        'questionCount' => (int) ($bySubtopic[$st->id] ?? 0),
                    ])->values(),
                ])->values(),
            ])->values(),
        ];
    }

    /** Create (id = null) or update an item; returns the fresh overview. */
    public function save(string $type, array $v, ?int $id = null): array
    {
        DB::transaction(function () use ($type, $v, $id) {
            match ($type) {
                'classes' => $this->saveClass($v, $id),
                'boards' => $this->saveBoard($v, $id),
                'exams' => $this->saveExam($v, $id),
                'subjects' => $this->saveSubject($v, $id),
                'topics' => $this->saveTopic($v, $id),
                'subtopics' => $this->saveSubtopic($v, $id),
            };
        });
        $this->flushCaches();

        return $this->overview();
    }

    public function delete(string $type, int $id): array
    {
        $model = $this->find($type, $id);
        [$questions, $tests] = $this->usage($type, $id);
        if ($questions > 0 || $tests > 0) {
            $what = array_filter([$questions ? "{$questions} question".($questions > 1 ? 's' : '') : null, $tests ? "{$tests} test".($tests > 1 ? 's' : '') : null]);
            throw new ApiException(409, "Can’t delete “{$model->name}”: ".implode(' and ', $what).' still use it. Move or remove them first, or mark it inactive.', 'in_use');
        }
        $model->delete();
        $this->flushCaches();

        return $this->overview();
    }

    /* ------------------------------------------------------------------ savers */

    private function saveClass(array $v, ?int $id): void
    {
        $c = $id ? $this->find('classes', $id) : new SchoolClass(['category_id' => Category::idFor(Category::CLASS_WISE)]);
        $c->fill([
            'name' => $v['name'],
            'level' => $v['level'],
            'slug' => $this->slug(SchoolClass::query(), $v['name'], $c->id),
            'is_active' => $v['isActive'] ?? true,
        ])->save();
    }

    private function saveBoard(array $v, ?int $id): void
    {
        $b = $id ? $this->find('boards', $id) : new Board;
        $b->fill([
            'name' => $v['name'],
            'description' => $v['description'] ?? null,
            'slug' => $this->slug(Board::query(), $v['name'], $b->id),
            'is_active' => $v['isActive'] ?? true,
        ])->save();
    }

    private function saveExam(array $v, ?int $id): void
    {
        $e = $id ? $this->find('exams', $id) : new EntranceExam(['category_id' => Category::idFor(Category::ENTRANCE)]);
        $e->fill([
            'name' => $v['name'],
            'short_name' => $v['shortName'],
            'conducted_by' => $v['conductedBy'] ?? null,
            'description' => $v['description'] ?? null,
            'slug' => $this->slug(EntranceExam::query(), $v['shortName'], $e->id),
            'is_active' => $v['isActive'] ?? true,
        ])->save();
    }

    private function saveSubject(array $v, ?int $id): void
    {
        // The owning class/exam is fixed after creation (questions and tests store it too).
        $s = $id ? $this->find('subjects', $id) : new Subject([
            'class_id' => $v['category'] === Category::CLASS_WISE ? (int) $v['classId'] : null,
            'entrance_exam_id' => $v['category'] === Category::ENTRANCE ? (int) $v['examId'] : null,
        ]);
        $siblings = Subject::query()->where('class_id', $s->class_id)->where('entrance_exam_id', $s->entrance_exam_id);
        $s->fill([
            'name' => $v['name'],
            'icon' => $v['icon'] ?? ($s->icon ?: 'book'),
            'description' => $v['description'] ?? $s->description,
            'is_active' => $v['isActive'] ?? ($s->exists ? $s->is_active : true),
            'display_order' => $v['displayOrder'] ?? ($s->exists ? $s->display_order : (int) (clone $siblings)->max('display_order') + 1),
            'slug' => $this->slug(clone $siblings, $v['name'], $s->id),
        ])->save();
    }

    private function saveTopic(array $v, ?int $id): void
    {
        // The parent subject is fixed after creation (questions store subject_id too).
        $t = $id ? $this->find('topics', $id) : new Topic(['subject_id' => (int) $v['subjectId']]);
        $t->fill([
            'name' => $v['name'],
            'description' => $v['description'] ?? $t->description,
            'is_active' => $v['isActive'] ?? ($t->exists ? $t->is_active : true),
            'slug' => $this->slug(Topic::query()->where('subject_id', $t->subject_id), $v['name'], $t->id),
            'sort_order' => $v['sortOrder'] ?? ($t->exists ? $t->sort_order : (int) Topic::query()->where('subject_id', $t->subject_id)->max('sort_order') + 1),
        ])->save();
    }

    private function saveSubtopic(array $v, ?int $id): void
    {
        $st = $id ? $this->find('subtopics', $id) : new Subtopic(['topic_id' => (int) $v['topicId']]);
        $st->fill([
            'name' => $v['name'],
            'description' => $v['description'] ?? $st->description,
            'is_active' => $v['isActive'] ?? ($st->exists ? $st->is_active : true),
            'slug' => $this->slug(Subtopic::query()->where('topic_id', $st->topic_id), $v['name'], $st->id),
            'sort_order' => $v['sortOrder'] ?? ($st->exists ? $st->sort_order : (int) Subtopic::query()->where('topic_id', $st->topic_id)->max('sort_order') + 1),
        ])->save();
    }

    /* ----------------------------------------------------------------- helpers */

    private function find(string $type, int $id): Model
    {
        $model = match ($type) {
            'classes' => SchoolClass::query()->find($id),
            'boards' => Board::query()->find($id),
            'exams' => EntranceExam::query()->find($id),
            'subjects' => Subject::query()->find($id),
            'topics' => Topic::query()->find($id),
            'subtopics' => Subtopic::query()->find($id),
        };
        if (! $model) {
            throw new ApiException(404, 'Item not found.', 'not_found');
        }

        return $model;
    }

    /** @return array{0: int, 1: int} [questions, tests] referencing the item (incl. soft-deleted questions). */
    private function usage(string $type, int $id): array
    {
        $col = match ($type) {
            'classes' => 'class_id',
            'boards' => 'board_id',
            'exams' => 'entrance_exam_id',
            'subjects' => 'subject_id',
            'topics' => 'topic_id',
            'subtopics' => 'subtopic_id',
        };
        $questions = $type === 'boards' ? 0 : Question::withTrashed()->where($col, $id)->count();

        return [$questions, Test::query()->where($col, $id)->count()];
    }

    private function slug($query, string $name, ?int $ignoreId): string
    {
        $base = Str::slug($name) ?: 'item';
        $slug = $base;
        $i = 2;
        while ((clone $query)->where('slug', $slug)->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))->exists()) {
            $slug = "{$base}-".$i++;
        }

        return $slug;
    }

    private function flushCaches(): void
    {
        foreach (['catalog:classes', 'catalog:boards', 'catalog:exams', 'admin:catalog-tree'] as $key) {
            Cache::forget($key);
        }
    }

    private function presentClass(SchoolClass $c, int $questions): array
    {
        return ['id' => (string) $c->id, 'level' => $c->level, 'name' => $c->name, 'isActive' => $c->is_active, 'subjectIds' => $c->subjects->pluck('id')->map(fn ($i) => (string) $i)->values(), 'questionCount' => $questions];
    }

    private function presentBoard(Board $b): array
    {
        return ['id' => (string) $b->id, 'name' => $b->name, 'description' => $b->description, 'isActive' => $b->is_active];
    }

    private function presentExam(EntranceExam $e, int $questions): array
    {
        return ['id' => (string) $e->id, 'name' => $e->name, 'shortName' => $e->short_name, 'conductedBy' => $e->conducted_by, 'description' => $e->description, 'isActive' => $e->is_active, 'subjectIds' => $e->subjects->pluck('id')->map(fn ($i) => (string) $i)->values(), 'questionCount' => $questions];
    }
}
