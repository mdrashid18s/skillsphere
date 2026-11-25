<?php

namespace Database\Seeders;

use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\SchoolClass;
use Illuminate\Database\Seeder;

/**
 * LOCAL/TESTING ONLY. Fills every (class|exam) × subtopic with placeholder questions marked
 * "[Sample]" so the full flow can be exercised. Never run in production — load real content
 * through the admin panel or POST /admin/questions/import.
 */
class SampleQuestionSeeder extends Seeder
{
    public function run(int $perSubtopic = 8): void
    {
        if (app()->isProduction()) {
            $this->command?->error('SampleQuestionSeeder refuses to run in production.');

            return;
        }

        $owners = [
            ...SchoolClass::query()->whereIn('level', [10, 12])->with('subjects.topics.subtopics')->get()->map(fn ($c) => ['class_id' => $c->id, 'entrance_exam_id' => null, 'category' => $c->category_id, 'subjects' => $c->subjects]),
            ...EntranceExam::query()->whereIn('slug', ['neet', 'jee-main'])->with('subjects.topics.subtopics')->get()->map(fn ($e) => ['class_id' => null, 'entrance_exam_id' => $e->id, 'category' => $e->category_id, 'subjects' => $e->subjects]),
        ];

        foreach ($owners as $o) {
            foreach ($o['subjects'] as $subject) {
                foreach ($subject->topics as $topic) {
                    foreach ($topic->subtopics as $subtopic) {
                        Question::factory()->count($perSubtopic)->create([
                            'category_id' => $o['category'],
                            'class_id' => $o['class_id'],
                            'entrance_exam_id' => $o['entrance_exam_id'],
                            'subject_id' => $subject->id,
                            'topic_id' => $topic->id,
                            'subtopic_id' => $subtopic->id,
                        ]);
                    }
                }
            }
        }
    }
}
