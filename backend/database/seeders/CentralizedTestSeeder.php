<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Plan;
use App\Models\Question;
use App\Models\Subject;
use App\Models\Subtopic;
use App\Models\Test;
use App\Models\TestQuestion;
use App\Models\Topic;
use App\Models\User;
use App\Services\Testing\FreeTestBuilder;
use Illuminate\Database\Seeder;

/**
 * Seeds the Free Tests controlled by Admin (5 per class and exam, the same questions for every student of the course)
 * plus curated Paid Plan Tests linked to active paid subscription plans. Idempotent.
 */
class CentralizedTestSeeder extends Seeder
{
    public function run(): void
    {
        $adminId = User::query()->where('role', User::ROLE_SUPER_ADMIN)->value('id')
            ?? User::query()->value('id');

        // The free tests: 5 per class and per entrance exam, the same paper for every student of the course.
        app(FreeTestBuilder::class)->buildAll();

        $fallbackSubId = Subject::query()->value('id');
        $fallbackTopicId = Topic::query()->value('id');
        $fallbackSubtopicId = Subtopic::query()->value('id');
        if (! $fallbackSubId || ! $fallbackTopicId || ! $fallbackSubtopicId) {
            return;
        }
        // Seed curated Paid Plan tests per active course that has plans (if none seeded yet).
        $samplePlanGroups = Plan::query()
            ->where('is_active', true)
            ->get()
            ->groupBy(fn (Plan $p) => $p->class_id ? 'c:'.$p->class_id : 'e:'.$p->entrance_exam_id)
            ->take(4);

        foreach ($samplePlanGroups as $key => $plans) {
            /** @var Plan $rep */
            $rep = $plans->first();
            $scopeKey = 'curated:paid:'.$key.':1';
            if (Test::query()->where('scope_key', $scopeKey)->exists()) {
                continue;
            }

            $qQuery = Question::query()->where('status', 'active');
            if ($rep->class_id) {
                $qQuery->where('class_id', $rep->class_id);
            } elseif ($rep->entrance_exam_id) {
                $qQuery->where('entrance_exam_id', $rep->entrance_exam_id);
            }
            $questions = $qQuery->orderBy('id')->limit(15)->get();
            if ($questions->isEmpty()) {
                continue;
            }

            $first = $questions->first();
            $scopeName = $rep->schoolClass?->name ?? $rep->entranceExam?->short_name ?? 'Course';

            $paidTest = Test::query()->create([
                'is_admin_managed' => true,
                'category_id' => $rep->class_id ? Category::idFor(Category::CLASS_WISE) : Category::idFor(Category::ENTRANCE),
                'class_id' => $rep->class_id,
                'board_id' => null,
                'entrance_exam_id' => $rep->entrance_exam_id,
                'subject_id' => $first->subject_id ?? $fallbackSubId,
                'topic_id' => $first->topic_id ?? $fallbackTopicId,
                'subtopic_id' => $first->subtopic_id ?? $fallbackSubtopicId,
                'mode' => Test::MODE_CENTRALIZED,
                'level' => Test::LEVEL_MEDIUM,
                'scope_key' => $scopeKey,
                'subject_ids' => $questions->pluck('subject_id')->unique()->values()->all(),
                'topic_ids' => $questions->pluck('topic_id')->unique()->values()->all(),
                'title' => "{$scopeName} Premium Assessment · Full Syllabus",
                'description' => "Subscriber-exclusive curated mock paper for {$scopeName} plan holders.",
                'status' => Test::STATUS_PUBLISHED,
                'access_type' => Test::ACCESS_PAID,
                'max_attempts' => 2,
                'total_questions' => $questions->count(),
                'duration_minutes' => 30,
                'marks_per_question' => 4,
                'negative_marks' => 1,
                'published_at' => now(),
                'created_by' => $adminId,
            ]);

            $now = now();
            TestQuestion::query()->insert($questions->values()->map(fn (Question $q, int $i) => [
                'test_id' => $paidTest->id,
                'question_id' => $q->id,
                'position' => $i + 1,
                'marks' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ])->all());

            $paidTest->plans()->sync($plans->pluck('id')->all());
        }
    }
}
