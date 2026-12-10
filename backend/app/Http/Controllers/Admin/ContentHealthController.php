<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\EntranceExam;
use App\Models\Note;
use App\Models\SchoolClass;
use App\Services\Testing\TestRules;
use App\Support\QuestionStats;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * GET /admin/content-health — how much content each class / exam has against what a test needs:
 * active questions per topic (by difficulty) compared with the questions in one test, and notes.
 */
class ContentHealthController extends Controller
{
    public function __invoke(TestRules $rules): JsonResponse
    {
        $target = (int) ($rules->toApi()['totalQuestions'] ?? 50);

        // Live questions per topic and difficulty; kept until a question or the catalog changes.
        $counts = collect(QuestionStats::remember('live-topic-difficulty', fn () => DB::table('questions')->whereNull('deleted_at')->where('status', 'active')
            ->select('topic_id', 'difficulty', DB::raw('COUNT(*) AS n'))
            ->groupBy('topic_id', 'difficulty')->get()
            ->map(fn ($r) => ['topic_id' => $r->topic_id, 'difficulty' => $r->difficulty, 'n' => (int) $r->n])->all()))
            ->groupBy('topic_id');

        $rows = DB::table('topics')
            ->join('subjects', 'subjects.id', '=', 'topics.subject_id')
            ->leftJoin('classes', 'classes.id', '=', 'subjects.class_id')
            ->leftJoin('entrance_exams', 'entrance_exams.id', '=', 'subjects.entrance_exam_id')
            ->select(
                'topics.id', 'topics.name AS topic', 'subjects.name AS subject',
                'subjects.class_id', 'subjects.entrance_exam_id', 'classes.name AS class_name', 'classes.level', 'entrance_exams.short_name AS exam_name',
            )
            ->orderBy('classes.level')->orderBy('entrance_exams.id')->orderBy('subjects.display_order')->orderBy('topics.sort_order')
            ->get()
            ->map(function ($r) use ($counts, $target) {
                $by = collect($counts->get($r->id, []))->pluck('n', 'difficulty');
                $total = (int) $by->sum();

                return [
                    'topicId' => (string) $r->id,
                    'owner' => $r->class_name ?? $r->exam_name,
                    'category' => $r->class_id ? 'class' : 'entrance',
                    'subject' => $r->subject,
                    'topic' => $r->topic,
                    'easy' => (int) ($by['easy'] ?? 0),
                    'medium' => (int) ($by['medium'] ?? 0),
                    'hard' => (int) ($by['hard'] ?? 0),
                    'total' => $total,
                    'missing' => max(0, $target - $total),
                ];
            });

        $notes = Note::query()->active()->select('class_id', 'entrance_exam_id', DB::raw('COUNT(*) AS n'))
            ->groupBy('class_id', 'entrance_exam_id')->get()
            ->mapWithKeys(fn ($n) => [($n->class_id ? 'c'.$n->class_id : 'e'.$n->entrance_exam_id) => (int) $n->n]);

        $owners = collect()
            ->concat(SchoolClass::query()->orderBy('level')->get()->map(fn ($c) => ['key' => 'c'.$c->id, 'name' => $c->name, 'category' => 'class']))
            ->concat(EntranceExam::query()->orderBy('id')->get()->map(fn ($e) => ['key' => 'e'.$e->id, 'name' => $e->short_name, 'category' => 'entrance']))
            ->map(function ($o) use ($rows, $notes, $target) {
                $mine = $rows->where('owner', $o['name']);

                return [
                    'name' => $o['name'],
                    'category' => $o['category'],
                    'questions' => (int) $mine->sum('total'),
                    'topics' => $mine->count(),
                    'readyTopics' => $mine->where('total', '>=', $target)->count(),
                    'questionsNeeded' => (int) $mine->sum('missing'),
                    'notes' => $notes[$o['key']] ?? 0,
                ];
            })->values();

        return $this->ok([
            'target' => $target,
            'summary' => [
                'topics' => $rows->count(),
                'ready' => $rows->where('total', '>=', $target)->count(),
                'empty' => $rows->where('total', 0)->count(),
                'questionsNeeded' => (int) $rows->sum('missing'),
            ],
            'owners' => $owners->all(),
            'topics' => $rows->values()->all(),
        ]);
    }
}
