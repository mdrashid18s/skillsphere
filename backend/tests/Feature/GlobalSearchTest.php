<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\Coupon;
use App\Models\Note;
use App\Models\Plan;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\StaffRole;
use App\Models\Subject;
use App\Models\Subtopic;
use App\Models\Test;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GlobalSearchTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
    }

    public function test_public_search_returns_classes_subjects_and_plans(): void
    {
        Plan::query()->create([
            'name' => 'Physics Booster Pack',
            'slug' => 'physics-booster',
            'price' => 299,
            'test_count' => 20,
            'duration_days' => 90,
            'features' => [],
            'is_active' => true,
        ]);

        $res = $this->getJson('/api/v1/public/search?q=Physics')->assertOk();
        $items = collect($res->json('data.items'));

        $this->assertTrue($items->contains(fn ($i) => $i['group'] === 'Subjects' && str_contains($i['title'], 'Physics')));
        $this->assertTrue($items->contains(fn ($i) => $i['group'] === 'Plans' && $i['title'] === 'Physics Booster Pack'));
    }

    public function test_student_search_shows_published_tests_and_blocks_staff_records(): void
    {
        $cls = SchoolClass::query()->where('level', 12)->firstOrFail();
        $board = Board::query()->firstOrFail();
        $subject = Subject::query()->where('class_id', $cls->id)->firstOrFail();
        $topic = $subject->topics()->firstOrFail();
        $subtopic = $topic->subtopics()->firstOrFail();

        Test::query()->create([
            'is_admin_managed' => true,
            'category_id' => $cls->category_id,
            'class_id' => $cls->id,
            'board_id' => $board->id,
            'subject_id' => $subject->id,
            'topic_id' => $topic->id,
            'subtopic_id' => $subtopic->id,
            'mode' => Test::MODE_CENTRALIZED,
            'title' => 'Alpha Newton Mock Test',
            'status' => Test::STATUS_PUBLISHED,
            'access_type' => 'free',
            'total_questions' => 10,
            'duration_minutes' => 15,
            'marks_per_question' => 4,
            'negative_marks' => 1,
        ]);

        Test::query()->create([
            'is_admin_managed' => true,
            'category_id' => $cls->category_id,
            'class_id' => $cls->id,
            'board_id' => $board->id,
            'subject_id' => $subject->id,
            'topic_id' => $topic->id,
            'subtopic_id' => $subtopic->id,
            'mode' => Test::MODE_CENTRALIZED,
            'title' => 'Alpha Secret Draft Test',
            'status' => Test::STATUS_DRAFT,
            'access_type' => 'free',
            'total_questions' => 10,
            'duration_minutes' => 15,
            'marks_per_question' => 4,
            'negative_marks' => 1,
        ]);

        $student = User::factory()->create(['name' => 'Alpha Target Student']);

        $res = $this->actingAs($student)->getJson('/api/v1/search?q=Alpha')->assertOk();
        $items = collect($res->json('data.items'));

        $this->assertTrue($items->contains(fn ($i) => $i['title'] === 'Alpha Newton Mock Test'));
        $this->assertFalse($items->contains(fn ($i) => $i['title'] === 'Alpha Secret Draft Test'));
        $this->assertFalse($items->contains(fn ($i) => $i['group'] === 'Students'));
    }

    public function test_admin_search_and_reviewer_rbac_enforced(): void
    {
        $student = User::factory()->create(['name' => 'Zebra Learner', 'email' => 'zebra@example.com']);
        $superAdmin = User::factory()->superAdmin()->create();
        $reviewer = User::factory()->reviewer()->create();

        $adminItems = collect($this->actingAs($superAdmin)->getJson('/api/v1/search?q=Zebra')->assertOk()->json('data.items'));
        $this->assertTrue($adminItems->contains(fn ($i) => $i['group'] === 'Students' && $i['title'] === 'Zebra Learner'));
        $zebraRow = $adminItems->first(fn ($i) => $i['group'] === 'Students' && $i['title'] === 'Zebra Learner');
        $this->assertIsArray($zebraRow);
        $this->assertStringNotContainsString('zebra@example.com', (string) ($zebraRow['subtitle'] ?? ''));

        $reviewerItems = collect($this->actingAs($reviewer)->getJson('/api/v1/search?q=Zebra')->assertOk()->json('data.items'));
        $this->assertFalse($reviewerItems->contains(fn ($i) => $i['group'] === 'Students'));
    }

    public function test_unauthenticated_and_short_or_wildcard_queries_behave_safely(): void
    {
        $this->getJson('/api/v1/search?q=Physics')->assertUnauthorized();

        $student = User::factory()->create();
        $this->actingAs($student)->getJson('/api/v1/search?q=P')->assertOk()->assertJsonPath('data.items', []);
        $this->actingAs($student)->getJson('/api/v1/search?q=%')->assertOk()->assertJsonPath('data.items', []);
        $this->actingAs($student)->getJson('/api/v1/search?q=___')->assertOk()->assertJsonPath('data.items', []);
    }

    public function test_reviewer_search_is_restricted_to_assigned_review_questions(): void
    {
        $writer = User::factory()->contentManager()->create();
        $reviewerA = User::factory()->reviewer()->create(['name' => 'Reviewer One']);
        $reviewerB = User::factory()->reviewer()->create(['name' => 'Reviewer Two']);
        $subtopic = Subtopic::query()->with('topic.subject')->whereHas('topic.subject', fn ($q) => $q->whereNotNull('class_id'))->firstOrFail();

        $payload = fn (string $text) => [
            'category' => 'class',
            'classId' => $subtopic->topic->subject->class_id,
            'subjectId' => $subtopic->topic->subject_id,
            'topicId' => $subtopic->topic_id,
            'difficulty' => 'easy',
            'text' => $text,
            'options' => ['A' => '1', 'B' => '2', 'C' => '3', 'D' => '4'],
            'correctOption' => 'A',
            'explanation' => 'Explanation text',
            'marks' => 4,
            'status' => Question::STATUS_REVIEW,
        ];

        $this->actingAs($writer)->postJson('/api/v1/admin/questions', $payload('QuantumPhotonFirst review item'))->assertCreated();
        $this->actingAs($writer)->postJson('/api/v1/admin/questions', $payload('QuantumPhotonSecond review item'))->assertCreated();

        $itemsA = collect($this->actingAs($reviewerA)->getJson('/api/v1/search?q=QuantumPhoton')->assertOk()->json('data.items'));
        $itemsB = collect($this->actingAs($reviewerB)->getJson('/api/v1/search?q=QuantumPhoton')->assertOk()->json('data.items'));

        $this->assertTrue($itemsA->contains(fn ($i) => $i['group'] === 'Review Queue' && str_contains($i['title'], 'QuantumPhotonFirst')));
        $this->assertFalse($itemsA->contains(fn ($i) => str_contains($i['title'], 'QuantumPhotonSecond')));
        $this->assertTrue($itemsB->contains(fn ($i) => $i['group'] === 'Review Queue' && str_contains($i['title'], 'QuantumPhotonSecond')));
        $this->assertFalse($itemsB->contains(fn ($i) => str_contains($i['title'], 'QuantumPhotonFirst')));
    }

    public function test_super_admin_custom_role_and_student_preview_scope(): void
    {
        $cls = SchoolClass::query()->where('level', 12)->firstOrFail();
        $subject = Subject::query()->where('class_id', $cls->id)->firstOrFail();

        $superAdmin = User::factory()->superAdmin()->create();
        $reviewer = User::factory()->reviewer()->create(['name' => 'Nebula Reviewer']);
        User::factory()->create(['name' => 'Nebula Student']);
        Coupon::query()->create(['code' => 'NEBULA50', 'type' => Coupon::PERCENT, 'value' => 50, 'is_active' => true]);
        Note::query()->create(['title' => 'Nebula Formula Sheet', 'class_id' => $cls->id, 'subject_id' => $subject->id, 'is_free' => true, 'is_active' => true, 'display_order' => 1]);

        StaffRole::query()->create(['key' => 'notes_only', 'name' => 'Notes Desk', 'access' => ['coupons' => ['view'], 'notes' => ['view']]]);
        $customMember = User::factory()->create(['role' => 'notes_only']);

        $superItems = collect($this->actingAs($superAdmin)->getJson('/api/v1/search?q=Nebula')->assertOk()->json('data.items'));
        $this->assertTrue($superItems->contains(fn ($i) => $i['group'] === 'Team' && $i['title'] === 'Nebula Reviewer'));
        $this->assertTrue($superItems->contains(fn ($i) => $i['group'] === 'Students' && $i['title'] === 'Nebula Student'));
        $this->assertTrue($superItems->contains(fn ($i) => $i['group'] === 'Coupons' && $i['title'] === 'NEBULA50'));

        // Staff previewing as student drops all admin/team/coupon groups cleanly.
        $previewItems = collect($this->actingAs($superAdmin)->getJson('/api/v1/search?q=Nebula&scope=student')->assertOk()->json('data.items'));
        $this->assertFalse($previewItems->contains(fn ($i) => in_array($i['group'], ['Team', 'Students', 'Coupons'], true)));
        $this->assertTrue($previewItems->contains(fn ($i) => $i['group'] === 'Study Notes' && $i['title'] === 'Nebula Formula Sheet'));

        // Future/custom role sees only sections permitted to it.
        $customItems = collect($this->actingAs($customMember)->getJson('/api/v1/search?q=Nebula')->assertOk()->json('data.items'));
        $this->assertTrue($customItems->contains(fn ($i) => $i['group'] === 'Coupons' && $i['title'] === 'NEBULA50'));
        $this->assertTrue($customItems->contains(fn ($i) => $i['group'] === 'Study Notes' && $i['title'] === 'Nebula Formula Sheet'));
        $this->assertFalse($customItems->contains(fn ($i) => in_array($i['group'], ['Team', 'Students', 'Questions', 'Review Queue'], true)));

        // Suppress unused variable warning for $reviewer in static inspection.
        $this->assertNotNull($reviewer->id);
    }
}
