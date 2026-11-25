<?php

namespace App\Http\Controllers;

use App\Models\Board;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Topic;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/** Read-only catalog for the test configuration wizard, read straight from the database. */
class CatalogController extends Controller
{
    // Read straight from the database (no cache) so edits in the admin panel or phpMyAdmin show at once.

    public function classes(): JsonResponse
    {
        return $this->ok((fn () => SchoolClass::query()->where('is_active', true)->orderBy('level')->get()
            ->map(fn ($c) => ['id' => (string) $c->id, 'level' => $c->level, 'name' => $c->name, 'description' => $c->level <= 5 ? 'Primary' : ($c->level <= 8 ? 'Middle school' : ($c->level <= 10 ? 'Secondary' : 'Senior secondary'))])->values()->all())());
    }

    public function boards(): JsonResponse
    {
        return $this->ok((fn () => Board::query()->where('is_active', true)->orderBy('name')->get()
            ->map(fn ($b) => ['id' => (string) $b->id, 'name' => $b->name, 'description' => $b->description])->values()->all())());
    }

    public function exams(): JsonResponse
    {
        return $this->ok((fn () => EntranceExam::query()->where('is_active', true)->orderBy('id')->get()
            ->map(fn ($e) => ['id' => (string) $e->id, 'name' => $e->name, 'shortName' => $e->short_name, 'conductedBy' => $e->conducted_by, 'description' => $e->description])->values()->all())());
    }

    /** GET /catalog/subjects?category=class&scope={classId|examId} */
    public function subjects(Request $request): JsonResponse
    {
        $data = $request->validate(['category' => ['required', 'in:class,entrance'], 'scope' => ['required', 'integer']]);
        $owner = $data['category'] === 'class' ? SchoolClass::query()->findOrFail($data['scope']) : EntranceExam::query()->findOrFail($data['scope']);

        // Each class/exam owns its subjects (subjects.class_id / subjects.entrance_exam_id).
        return $this->ok($owner->subjects()->where('is_active', true)->withCount(['topics' => fn ($q) => $q->where('is_active', true)])->get()
            ->map(fn (Subject $s) => ['id' => (string) $s->id, 'name' => $s->name, 'icon' => $s->icon, 'topicCount' => $s->topics_count]));
    }

    public function topics(Subject $subject): JsonResponse
    {
        return $this->ok($subject->topics()->where('is_active', true)->withCount(['subtopics' => fn ($q) => $q->where('is_active', true)])->get()
            ->map(fn ($t) => ['id' => (string) $t->id, 'name' => $t->name, 'subjectId' => (string) $subject->id, 'subtopicCount' => $t->subtopics_count]));
    }

    public function subtopics(Topic $topic): JsonResponse
    {
        return $this->ok($topic->subtopics()->where('is_active', true)->withCount(['questions' => fn ($q) => $q->where('status', 'active')])->get()
            ->map(fn ($s) => ['id' => (string) $s->id, 'name' => $s->name, 'topicId' => (string) $topic->id, 'questionCount' => $s->questions_count]));
    }
}
