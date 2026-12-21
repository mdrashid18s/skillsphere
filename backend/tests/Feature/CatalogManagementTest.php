<?php

namespace Tests\Feature;

use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CatalogManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        $this->actingAs($this->withPackages(User::factory()->superAdmin()->create()));
    }

    public function test_full_hierarchy_can_be_created_and_shows_up_for_students(): void
    {
        $exam = collect($this->postJson('/api/v1/admin/catalog/exams', ['name' => 'Olympiad', 'shortName' => 'IOI'])->assertCreated()->json('data.exams'))->firstWhere('shortName', 'IOI');

        // The subject belongs to that exam (subjects.entrance_exam_id).
        $subjects = $this->postJson('/api/v1/admin/catalog/subjects', ['name' => 'Computer Science', 'icon' => 'book', 'category' => 'entrance', 'examId' => (int) $exam['id']])->assertCreated()->json('data.subjects');
        $cs = collect($subjects)->firstWhere('name', 'Computer Science');
        $this->assertSame($exam['id'], $cs['examId']);
        $this->postJson('/api/v1/admin/catalog/subjects', ['name' => 'computer science', 'category' => 'entrance', 'examId' => (int) $exam['id']])->assertStatus(422)->assertJsonStructure(['errors' => ['name']]);

        $topics = $this->postJson('/api/v1/admin/catalog/topics', ['name' => 'Programming', 'subjectId' => (int) $cs['id']])->assertCreated()->json('data.subjects');
        $topic = collect(collect($topics)->firstWhere('id', $cs['id'])['topics'])->firstWhere('name', 'Programming');

        // No subtopics: the catalog ends at topics, and the topic list has no subtopics in it.
        $this->assertArrayNotHasKey('subtopics', $topic);
        $this->postJson('/api/v1/admin/catalog/subtopics', ['name' => 'Loops', 'topicId' => (int) $topic['id']])->assertNotFound();
        $this->postJson('/api/v1/admin/catalog/topics', ['name' => 'programming', 'subjectId' => (int) $cs['id']])->assertStatus(422)->assertJsonStructure(['errors' => ['name']]);
        $this->postJson('/api/v1/admin/catalog/boards', ['name' => 'IB', 'description' => 'International Baccalaureate'])->assertCreated();

        // Students see the new exam and only its own subject in the wizard.
        $this->getJson('/api/v1/catalog/exams')->assertOk()->assertJsonFragment(['shortName' => 'IOI']);
        $this->getJson("/api/v1/catalog/subjects?category=entrance&scope={$exam['id']}")->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Computer Science');
        $this->getJson('/api/v1/catalog/boards')->assertJsonFragment(['name' => 'IB']);
    }

    public function test_each_class_and_exam_has_its_own_subjects_and_topics(): void
    {
        $class12 = SchoolClass::query()->where('level', 12)->firstOrFail();
        $physics12 = Subject::query()->where('class_id', $class12->id)->where('slug', 'physics')->firstOrFail();
        $neetPhysics = Subject::query()->whereHas('entranceExam', fn ($q) => $q->where('slug', 'neet'))->where('slug', 'physics')->firstOrFail();

        $this->assertNotSame($physics12->id, $neetPhysics->id);
        $this->assertNotEquals($physics12->topics()->pluck('id')->all(), $neetPhysics->topics()->pluck('id')->all());

        // A topic added to NEET Physics does not appear under Class 12 Physics.
        $this->postJson('/api/v1/admin/catalog/topics', ['name' => 'Modern Physics', 'subjectId' => $neetPhysics->id])->assertCreated();
        $this->getJson("/api/v1/catalog/subjects/{$neetPhysics->id}/topics")->assertJsonFragment(['name' => 'Modern Physics']);
        $this->getJson("/api/v1/catalog/subjects/{$physics12->id}/topics")->assertJsonMissing(['name' => 'Modern Physics']);
    }

    public function test_class_can_be_updated_and_deactivated(): void
    {
        $class = SchoolClass::query()->where('level', 9)->firstOrFail();

        $this->putJson("/api/v1/admin/catalog/classes/{$class->id}", ['name' => 'Class 9 (Std IX)', 'level' => 9, 'isActive' => false])->assertOk();

        $this->assertSame(['mathematics', 'science'], $class->fresh()->subjects()->pluck('slug')->all());
        $this->getJson('/api/v1/catalog/classes')->assertOk()->assertJsonMissing(['name' => 'Class 9 (Std IX)']);
        // Level must stay unique.
        $this->putJson("/api/v1/admin/catalog/classes/{$class->id}", ['name' => 'X', 'level' => 10])->assertStatus(422);
    }

    public function test_items_in_use_cannot_be_deleted_but_unused_ones_can(): void
    {
        (new SampleQuestionSeeder)->run(1);
        $used = $this->subtopicOf('projectile-motion', 12)->topic_id;
        $this->deleteJson("/api/v1/admin/catalog/topics/{$used}")->assertStatus(409)->assertJsonPath('code', 'in_use');

        $board = $this->postJson('/api/v1/admin/catalog/boards', ['name' => 'Temp board'])->json('data.boards');
        $id = collect($board)->firstWhere('name', 'Temp board')['id'];
        $this->deleteJson("/api/v1/admin/catalog/boards/{$id}")->assertOk();
        $this->assertDatabaseMissing('boards', ['name' => 'Temp board']);
    }

    public function test_test_rules_apply_to_new_attempts(): void
    {
        (new SampleQuestionSeeder)->run(8);
        $this->putJson('/api/v1/admin/test-rules', ['totalQuestions' => 20, 'durationMinutes' => 30, 'marksPerQuestion' => 4, 'negativeMarks' => 5])->assertStatus(422);
        $this->putJson('/api/v1/admin/test-rules', ['totalQuestions' => 20, 'durationMinutes' => 30, 'marksPerQuestion' => 3, 'negativeMarks' => 1])->assertOk()->assertJsonPath('data.totalQuestions', 20);

        $this->getJson('/api/v1/tests/config')->assertJsonPath('data.durationMinutes', 30);

        $sub = $this->subtopicOf('projectile-motion', 12);
        $attempt = $this->postJson('/api/v1/attempts', [
            'category' => 'class', 'class_id' => SchoolClass::query()->where('level', 12)->value('id'), 'board_id' => 1,
            'subject_id' => $sub->topic->subject_id, 'topic_id' => $sub->topic_id,
        ])->assertCreated()->json('data');

        $this->assertCount(20, $attempt['questions']);
        $this->assertSame(30, $attempt['durationMinutes']);
    }

    public function test_a_course_override_changes_only_that_courses_tests(): void
    {
        (new SampleQuestionSeeder)->run(8);
        $class12 = SchoolClass::query()->where('level', 12)->value('id');
        $class11 = SchoolClass::query()->where('level', 11)->value('id');

        // Negative marks above the (global) marks for a right answer are refused.
        $this->putJson("/api/v1/admin/test-rules/courses/class/{$class12}", ['negativeMarks' => 9])->assertStatus(422)->assertJsonStructure(['errors' => ['negativeMarks']]);

        $courses = $this->putJson("/api/v1/admin/test-rules/courses/class/{$class12}", ['totalQuestions' => 20, 'durationMinutes' => 25, 'marksPerQuestion' => 3, 'negativeMarks' => 0])
            ->assertOk()->json('data.courses');
        $this->assertSame(['totalQuestions' => 20, 'durationMinutes' => 25, 'marksPerQuestion' => 3, 'negativeMarks' => 0], collect($courses)->firstWhere('id', (string) $class12)['override']);

        $this->getJson("/api/v1/tests/config?class_id={$class12}")->assertJsonPath('data.durationMinutes', 25)->assertJsonPath('data.negativeMarks', 0);
        $this->getJson("/api/v1/tests/config?class_id={$class11}")->assertJsonPath('data.durationMinutes', 60);

        $sub = $this->subtopicOf('projectile-motion', 12);
        $attempt = $this->postJson('/api/v1/attempts', [
            'category' => 'class', 'class_id' => $class12, 'board_id' => 1,
            'subject_id' => $sub->topic->subject_id, 'topic_id' => $sub->topic_id,
        ])->assertCreated()->json('data');
        $this->assertCount(20, $attempt['questions']);
        $this->assertSame(25, $attempt['durationMinutes']);

        // Empty values remove the override.
        $this->putJson("/api/v1/admin/test-rules/courses/class/{$class12}", [])->assertOk();
        $this->getJson("/api/v1/tests/config?class_id={$class12}")->assertJsonPath('data.durationMinutes', 60);
    }

    public function test_mock_settings_are_saved_and_validated(): void
    {
        $rules = ['totalQuestions' => 50, 'durationMinutes' => 180, 'marksPerQuestion' => 4, 'negativeMarks' => 1];
        $this->putJson('/api/v1/admin/test-rules', $rules + ['mockQuestions' => 5])->assertStatus(422)->assertJsonStructure(['errors' => ['mockQuestions']]);

        $this->putJson('/api/v1/admin/test-rules', $rules + ['mockQuestions' => 75, 'mockMinutes' => 150])
            ->assertOk()
            ->assertJsonPath('data.durationMinutes', 180)
            ->assertJsonPath('data.mockMinutes', 150)
            ->assertJsonMissingPath('data.pyqFromYear');

        $this->getJson('/api/v1/public/catalog')->assertJsonPath('data.rules.mockQuestions', 75)->assertJsonMissingPath('data.rules.pyqToYear');
    }

    public function test_screen_lock_and_warnings_are_set_globally_and_per_course(): void
    {
        (new SampleQuestionSeeder)->run(8);
        $class12 = SchoolClass::query()->where('level', 12)->value('id');
        $class11 = SchoolClass::query()->where('level', 11)->value('id');
        $rules = ['totalQuestions' => 50, 'durationMinutes' => 60, 'marksPerQuestion' => 4, 'negativeMarks' => 1];

        $this->getJson('/api/v1/admin/test-rules')->assertOk()->assertJsonPath('data.screenLock', true)->assertJsonPath('data.maxWarnings', 3);
        $this->putJson('/api/v1/admin/test-rules', $rules + ['maxWarnings' => 11])->assertStatus(422)->assertJsonStructure(['errors' => ['maxWarnings']]);
        $this->putJson('/api/v1/admin/test-rules', $rules + ['maxWarnings' => 1])->assertOk()->assertJsonPath('data.maxWarnings', 1);

        // Class 12: no screen lock at all.
        $this->putJson("/api/v1/admin/test-rules/courses/class/{$class12}", ['screenLock' => false])->assertOk();
        $this->getJson("/api/v1/tests/config?class_id={$class12}")->assertJsonPath('data.screenLock', false);
        $this->getJson("/api/v1/tests/config?class_id={$class11}")->assertJsonPath('data.screenLock', true)->assertJsonPath('data.maxWarnings', 1);

        $sub = $this->subtopicOf('projectile-motion', 12);
        $this->postJson('/api/v1/attempts', [
            'category' => 'class', 'class_id' => $class12, 'board_id' => 1,
            'subject_id' => $sub->topic->subject_id, 'topic_id' => $sub->topic_id,
        ])->assertCreated()->assertJsonPath('data.integrity.screenLock', false)->assertJsonPath('data.integrity.maxWarnings', 1);
    }

    public function test_items_can_be_switched_inactive_and_back_in_one_click(): void
    {
        $class = SchoolClass::query()->where('level', 9)->firstOrFail();
        $subject = $class->subjects()->firstOrFail();
        $topic = $subject->topics()->firstOrFail();

        // A topic switched off disappears from the students' topic list, and nothing else changes.
        $subjects = $this->putJson("/api/v1/admin/catalog/topics/{$topic->id}/status", ['isActive' => false])->assertOk()->json('data.subjects');
        $this->assertFalse(collect(collect($subjects)->firstWhere('id', (string) $subject->id)['topics'])->firstWhere('id', (string) $topic->id)['isActive']);
        $this->assertSame($topic->name, $topic->fresh()->name);
        $this->getJson("/api/v1/catalog/subjects/{$subject->id}/topics")->assertJsonMissing(['name' => $topic->name]);

        $this->putJson("/api/v1/admin/catalog/topics/{$topic->id}/status", ['isActive' => true])->assertOk();
        $this->getJson("/api/v1/catalog/subjects/{$subject->id}/topics")->assertJsonFragment(['name' => $topic->name]);

        // A class switched off leaves the students' class list.
        $this->putJson("/api/v1/admin/catalog/classes/{$class->id}/status", ['isActive' => false])->assertOk()->assertJsonPath('data.classes.'.SchoolClass::query()->orderBy('level')->pluck('id')->search($class->id).'.isActive', false);
        $this->getJson('/api/v1/catalog/classes')->assertJsonMissing(['name' => $class->name]);

        $this->putJson("/api/v1/admin/catalog/classes/{$class->id}/status", [])->assertStatus(422)->assertJsonStructure(['errors' => ['isActive']]);
        $this->putJson('/api/v1/admin/catalog/classes/999999/status', ['isActive' => true])->assertNotFound();
    }

    public function test_students_cannot_manage_the_catalog(): void
    {
        $this->actingAs(User::factory()->create())->postJson('/api/v1/admin/catalog/boards', ['name' => 'X'])->assertForbidden();
        $this->putJson('/api/v1/admin/catalog/boards/1/status', ['isActive' => false])->assertForbidden();
        $this->getJson('/api/v1/admin/test-rules')->assertForbidden();
    }
}
