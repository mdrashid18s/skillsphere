<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Catalog mapping like a strict hierarchy (same pattern as courses → subjects → topics → subtopics):
 *
 *   classes ─────────┐
 *                    ├── subjects (class_id OR entrance_exam_id) ── topics (subject_id) ── subtopics (topic_id)
 *   entrance_exams ──┘
 *
 * Every class and every entrance exam now has its OWN subjects (e.g. "Class 11 · Physics" and
 * "NEET · Physics" are separate rows with their own topics and subtopics). Before, subjects were
 * shared through the class_subject / entrance_exam_subject pivots.
 *
 * Data: each (class|exam, shared subject) pair becomes an owned copy with copies of its topics and
 * subtopics; questions, tests, adaptive settings, skill scores and subject analytics are re-pointed
 * to the copies; then the old shared rows and the pivot tables are removed.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('subjects', function (Blueprint $table) {
            $table->foreignId('class_id')->nullable()->after('id')->constrained('classes')->cascadeOnDelete();
            $table->foreignId('entrance_exam_id')->nullable()->after('class_id')->constrained('entrance_exams')->cascadeOnDelete();
            $table->text('description')->nullable()->after('icon');
            $table->boolean('is_active')->default(true)->after('description');
            $table->unsignedSmallInteger('display_order')->default(0)->after('is_active');
        });
        Schema::table('topics', function (Blueprint $table) {
            $table->text('description')->nullable()->after('name');
            $table->boolean('is_active')->default(true)->after('description');
        });
        Schema::table('subtopics', function (Blueprint $table) {
            $table->text('description')->nullable()->after('name');
            $table->boolean('is_active')->default(true)->after('description');
        });

        // Owned copies reuse the subject's slug, so the global slug index goes first.
        Schema::table('subjects', fn (Blueprint $table) => $table->dropUnique(['slug']));

        $this->splitSharedSubjects();

        Schema::table('subjects', function (Blueprint $table) {
            $table->unique(['class_id', 'slug']);
            $table->unique(['entrance_exam_id', 'slug']);
        });
        Schema::dropIfExists('class_subject');
        Schema::dropIfExists('entrance_exam_subject');
    }

    private function splitSharedSubjects(): void
    {
        $now = now();
        $shared = DB::table('subjects')->whereNull('class_id')->whereNull('entrance_exam_id')->get()->keyBy('id');
        if ($shared->isEmpty()) {
            return;
        }
        $topics = DB::table('topics')->whereIn('subject_id', $shared->keys())->orderBy('sort_order')->orderBy('id')->get()->groupBy('subject_id');
        $subtopics = DB::table('subtopics')->whereIn('topic_id', $topics->flatten()->pluck('id'))->orderBy('sort_order')->orderBy('id')->get()->groupBy('topic_id');

        // Every (owner, subject) pair in use: pivots, plus any combination questions/tests already use.
        $pairs = collect()
            ->concat(DB::table('class_subject')->get()->map(fn ($r) => ['class_id', $r->class_id, $r->subject_id]))
            ->concat(DB::table('entrance_exam_subject')->get()->map(fn ($r) => ['entrance_exam_id', $r->entrance_exam_id, $r->subject_id]));
        foreach (['questions', 'tests', 'difficulty_settings'] as $tbl) {
            $pairs = $pairs
                ->concat(DB::table($tbl)->whereNotNull('class_id')->whereNotNull('subject_id')->distinct()->get(['class_id', 'subject_id'])->map(fn ($r) => ['class_id', $r->class_id, $r->subject_id]))
                ->concat(DB::table($tbl)->whereNotNull('entrance_exam_id')->whereNotNull('subject_id')->distinct()->get(['entrance_exam_id', 'subject_id'])->map(fn ($r) => ['entrance_exam_id', $r->entrance_exam_id, $r->subject_id]));
        }
        $pairs = $pairs->filter(fn ($p) => $shared->has($p[2]))->unique(fn ($p) => implode(':', $p))->values();

        $order = [];
        foreach ($pairs as [$ownerCol, $ownerId, $oldSubjectId]) {
            $s = $shared[$oldSubjectId];
            $newSubjectId = DB::table('subjects')->insertGetId([
                'class_id' => $ownerCol === 'class_id' ? $ownerId : null,
                'entrance_exam_id' => $ownerCol === 'entrance_exam_id' ? $ownerId : null,
                'slug' => $s->slug,
                'name' => $s->name,
                'icon' => $s->icon,
                'is_active' => true,
                'display_order' => $order["{$ownerCol}:{$ownerId}"] = ($order["{$ownerCol}:{$ownerId}"] ?? 0) + 1,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $scope = fn ($q) => $q->where($ownerCol, $ownerId);

            foreach (['questions', 'tests', 'difficulty_settings'] as $tbl) {
                DB::table($tbl)->where($scope)->where('subject_id', $oldSubjectId)->update(['subject_id' => $newSubjectId]);
            }

            foreach ($topics[$oldSubjectId] ?? [] as $t) {
                $newTopicId = DB::table('topics')->insertGetId(['subject_id' => $newSubjectId, 'slug' => $t->slug, 'name' => $t->name, 'is_active' => true, 'sort_order' => $t->sort_order, 'created_at' => $now, 'updated_at' => $now]);
                foreach (['questions', 'tests', 'difficulty_settings'] as $tbl) {
                    DB::table($tbl)->where($scope)->where('topic_id', $t->id)->update(['topic_id' => $newTopicId]);
                }
                foreach ($subtopics[$t->id] ?? [] as $st) {
                    $newSubtopicId = DB::table('subtopics')->insertGetId(['topic_id' => $newTopicId, 'slug' => $st->slug, 'name' => $st->name, 'is_active' => true, 'sort_order' => $st->sort_order, 'created_at' => $now, 'updated_at' => $now]);
                    foreach (['questions', 'tests', 'difficulty_settings'] as $tbl) {
                        DB::table($tbl)->where($scope)->where('subtopic_id', $st->id)->update(['subtopic_id' => $newSubtopicId]);
                    }
                }
            }
        }

        // Adaptive scope keys embed the ids.
        foreach (DB::table('difficulty_settings')->get() as $d) {
            $head = $d->class_id ? "class:{$d->class_id}" : "exam:{$d->entrance_exam_id}";
            $key = $d->subtopic_id ? "{$head}|subject:{$d->subject_id}|topic:{$d->topic_id}|subtopic:{$d->subtopic_id}" : $d->scope_key;
            DB::table('difficulty_settings')->where('id', $d->id)->update(['scope_key' => $key]);
        }

        // Skill scores are per student: point each at the owned copy the student actually practised,
        // found through their answers (subtopics) or tests (subjects), latest first.
        $subtopicSlug = DB::table('subtopics')->pluck('slug', 'id');
        $viaAnswers = fn (int $userId, string $slug) => DB::table('student_answers')
            ->join('test_attempts', 'test_attempts.id', '=', 'student_answers.test_attempt_id')
            ->join('questions', 'questions.id', '=', 'student_answers.question_id')
            ->join('subtopics', 'subtopics.id', '=', 'questions.subtopic_id')
            ->where('test_attempts.user_id', $userId)->where('subtopics.slug', $slug)
            ->orderByDesc('test_attempts.id')->value('questions.subtopic_id');
        $viaTests = fn (int $userId, string $slug) => DB::table('test_attempts')
            ->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->join('subjects', 'subjects.id', '=', 'tests.subject_id')
            ->where('test_attempts.user_id', $userId)->where('subjects.slug', $slug)
            ->orderByDesc('test_attempts.id')->value('tests.subject_id');
        foreach (DB::table('skill_scores')->where(fn ($q) => $q->whereIn('subject_id', $shared->keys())->orWhereIn('subtopic_id', $subtopics->flatten()->pluck('id')))->get() as $sc) {
            $update = [];
            if ($sc->subtopic_id) {
                $update['subtopic_id'] = $viaAnswers($sc->user_id, $subtopicSlug[$sc->subtopic_id] ?? '');
            }
            if ($sc->subject_id) {
                $update['subject_id'] = $viaTests($sc->user_id, $shared[$sc->subject_id]->slug);
            }
            if (in_array(null, $update, true)) {
                DB::table('skill_scores')->where('id', $sc->id)->delete();
            } else {
                DB::table('skill_scores')->where('id', $sc->id)->update($update);
            }
        }

        // Subject analytics: rebuild from results now that tests point at owned subjects.
        DB::table('performance_analytics')->where('dimension', 'subject')->delete();
        $rows = DB::table('test_results')->join('test_attempts', 'test_attempts.id', '=', 'test_results.test_attempt_id')->join('tests', 'tests.id', '=', 'test_attempts.test_id')
            ->whereNotNull('test_attempts.submitted_at')
            ->get(['test_attempts.submitted_at', 'tests.subject_id', 'test_results.correct', 'test_results.incorrect'])
            ->groupBy(fn ($r) => substr((string) $r->submitted_at, 0, 10).'|'.$r->subject_id);
        foreach ($rows as $key => $group) {
            [$date, $subjectId] = explode('|', $key);
            $answered = $group->sum(fn ($r) => $r->correct + $r->incorrect);
            $correct = $group->sum('correct');
            DB::table('performance_analytics')->insert([
                'date' => $date, 'dimension' => 'subject', 'dimension_id' => (int) $subjectId,
                'attempts' => $group->count(), 'questions_answered' => $answered, 'questions_correct' => $correct,
                'avg_accuracy' => $answered ? round($correct / $answered * 100, 2) : null,
                'created_at' => $now, 'updated_at' => $now,
            ]);
        }

        // Nothing references the shared rows any more (topics/subtopics cascade).
        DB::table('subjects')->whereIn('id', $shared->keys())->delete();
    }

    public function down(): void
    {
        Schema::create('class_subject', function (Blueprint $table) {
            $table->foreignId('class_id')->constrained('classes')->cascadeOnDelete();
            $table->foreignId('subject_id')->constrained()->cascadeOnDelete();
            $table->primary(['class_id', 'subject_id']);
        });
        Schema::create('entrance_exam_subject', function (Blueprint $table) {
            $table->foreignId('entrance_exam_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subject_id')->constrained()->cascadeOnDelete();
            $table->primary(['entrance_exam_id', 'subject_id']);
        });
        foreach (DB::table('subjects')->get() as $s) {
            if ($s->class_id) {
                DB::table('class_subject')->insert(['class_id' => $s->class_id, 'subject_id' => $s->id]);
            } elseif ($s->entrance_exam_id) {
                DB::table('entrance_exam_subject')->insert(['entrance_exam_id' => $s->entrance_exam_id, 'subject_id' => $s->id]);
            }
        }
        Schema::table('subjects', function (Blueprint $table) {
            $table->dropUnique(['class_id', 'slug']);
            $table->dropUnique(['entrance_exam_id', 'slug']);
            $table->dropConstrainedForeignId('class_id');
            $table->dropConstrainedForeignId('entrance_exam_id');
            $table->dropColumn(['description', 'is_active', 'display_order']);
        });
        Schema::table('topics', fn (Blueprint $table) => $table->dropColumn(['description', 'is_active']));
        Schema::table('subtopics', fn (Blueprint $table) => $table->dropColumn(['description', 'is_active']));
    }
};
