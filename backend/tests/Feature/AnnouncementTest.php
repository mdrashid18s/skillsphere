<?php

namespace Tests\Feature;

use App\Models\Announcement;
use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\SchoolClass;
use App\Models\StaffRole;
use App\Models\Subscription;
use App\Models\User;
use App\Notifications\StudentMessage;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AnnouncementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->superAdmin()->create();
        $this->student = User::factory()->create();
    }

    /** @return array<string, mixed> */
    private function payload(array $overrides = []): array
    {
        return $overrides + ['title' => 'Exam dates are out', 'content' => "The mock test is on Sunday.\nBe on time.", 'priority' => 'important', 'action' => 'draft'];
    }

    public function test_admin_creates_a_draft_and_publishes_it(): void
    {
        $id = $this->actingAs($this->admin)->postJson('/api/v1/admin/announcements', $this->payload(['title' => '  Exam   dates are out ']))
            ->assertCreated()
            ->assertJsonPath('data.title', 'Exam dates are out')
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.state', 'draft')
            ->assertJsonPath('data.createdBy', $this->admin->name)
            ->json('data.id');

        $this->actingAs($this->student)->getJson('/api/v1/announcements')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/v1/announcements/{$id}")->assertNotFound();

        $this->actingAs($this->admin)->postJson("/api/v1/admin/announcements/{$id}/publish")->assertOk()->assertJsonPath('data.state', 'live');

        $this->actingAs($this->student)->getJson('/api/v1/announcements')
            ->assertOk()
            ->assertJsonPath('data.0.title', 'Exam dates are out')
            ->assertJsonPath('data.0.priority', 'important')
            ->assertJsonPath('data.0.read', false)
            ->assertJsonPath('unread', 1);
    }

    public function test_validation_rejects_missing_or_wrong_fields(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/admin/announcements', ['title' => ' ', 'content' => '', 'priority' => 'loud', 'action' => 'send'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['title', 'content', 'priority', 'action']);

        $this->postJson('/api/v1/admin/announcements', $this->payload(['publishAt' => now()->addDays(2)->toIso8601String(), 'expiresAt' => now()->addDay()->toIso8601String()]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['expiresAt']);

        $this->postJson('/api/v1/admin/announcements', $this->payload(['action' => 'publish', 'publishAt' => now()->subDay()->toIso8601String()]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['publishAt' => 'Choose today or a later date.']);

        $this->assertSame(0, Announcement::query()->count());
    }

    public function test_formatted_message_is_cleaned_and_kept(): void
    {
        $body = ['type' => 'doc', 'content' => [
            ['type' => 'heading', 'attrs' => ['level' => 2, 'onclick' => 'x'], 'content' => [['type' => 'text', 'text' => 'Mock test ']]],
            ['type' => 'paragraph', 'content' => [
                ['type' => 'text', 'text' => 'Sunday ', 'marks' => [['type' => 'bold'], ['type' => 'script']]],
                ['type' => 'field', 'attrs' => ['word' => 'name']],
                ['type' => 'image', 'attrs' => ['file' => 5, 'width' => 300]],
                ['type' => 'text', 'text' => 'at 10.'],
            ]],
            ['type' => 'bulletList', 'content' => [['type' => 'listItem', 'content' => [['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => 'Bring a pen']]]]]]],
            ['type' => 'paragraph'],
        ]];

        $id = $this->actingAs($this->admin)->postJson('/api/v1/admin/announcements', $this->payload(['content' => 'ignored', 'body' => $body, 'action' => 'publish']))
            ->assertCreated()
            ->assertJsonPath('data.content', "Mock test \nSunday at 10.\nBring a pen")
            ->assertJsonPath('data.body.content.0', ['type' => 'heading', 'attrs' => ['level' => 2], 'content' => [['type' => 'text', 'text' => 'Mock test ']]])
            ->assertJsonPath('data.body.content.1.content', [
                ['type' => 'text', 'text' => 'Sunday ', 'marks' => [['type' => 'bold']]],
                ['type' => 'text', 'text' => 'at 10.'],
            ])
            ->assertJsonCount(3, 'data.body.content')
            ->json('data.id');

        $this->actingAs($this->student)->getJson("/api/v1/announcements/{$id}")
            ->assertOk()
            ->assertJsonPath('data.body.content.2.type', 'bulletList');

        // A message that is only formatting has no words.
        $this->actingAs($this->admin)->postJson('/api/v1/admin/announcements', $this->payload(['content' => '', 'body' => ['type' => 'doc', 'content' => [['type' => 'paragraph', 'content' => [['type' => 'image', 'attrs' => ['file' => 1]]]]]]]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['content' => 'Write the announcement.']);
    }

    public function test_plain_message_becomes_paragraphs(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/admin/announcements', $this->payload(['content' => "Line one\nline two\n\n\n\nNext part"]))
            ->assertCreated()
            ->assertJsonPath('data.content', "Line one\nline two\n\nNext part")
            ->assertJsonPath('data.body', ['type' => 'doc', 'content' => [
                ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => 'Line one'], ['type' => 'hardBreak'], ['type' => 'text', 'text' => 'line two']]],
                ['type' => 'paragraph', 'content' => [['type' => 'text', 'text' => 'Next part']]],
            ]]);
    }

    public function test_scheduled_and_expired_announcements_stay_hidden_from_students(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/admin/announcements', $this->payload(['action' => 'publish', 'publishAt' => now()->addDay()->toIso8601String()]))
            ->assertCreated()
            ->assertJsonPath('data.status', 'published')
            ->assertJsonPath('data.state', 'scheduled');
        Announcement::factory()->expired()->create(['title' => 'Old news']);
        $live = Announcement::factory()->published()->create(['title' => 'Live now']);

        $this->actingAs($this->student)->getJson('/api/v1/announcements')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', (string) $live->id);

        $this->travel(2)->days();
        $this->getJson('/api/v1/announcements')->assertJsonCount(2, 'data');

        $stats = $this->actingAs($this->admin)->getJson('/api/v1/admin/announcements')->assertOk()->json('stats');
        $this->assertSame(['total' => 3, 'live' => 2, 'scheduled' => 0, 'draft' => 0, 'expired' => 1, 'unpublished' => 0], array_intersect_key($stats, array_flip(['total', 'live', 'scheduled', 'draft', 'expired', 'unpublished'])));
        $this->getJson('/api/v1/admin/announcements?state=expired')->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Old news');
    }

    public function test_student_marks_read_once_and_reads_all(): void
    {
        $first = Announcement::factory()->published()->create();
        Announcement::factory()->count(2)->published()->create();

        $this->actingAs($this->student)->getJson('/api/v1/announcements/unread-count')->assertJsonPath('data.unread', 3);
        $this->postJson("/api/v1/announcements/{$first->id}/read")->assertOk()->assertJsonPath('data.unread', 2);
        $this->postJson("/api/v1/announcements/{$first->id}/read")->assertOk()->assertJsonPath('data.unread', 2);
        $this->assertSame(1, DB::table('announcement_reads')->where('announcement_id', $first->id)->count());

        $this->getJson("/api/v1/announcements/{$first->id}")->assertOk()->assertJsonPath('data.read', true);
        $this->getJson('/api/v1/announcements?filter=unread')->assertJsonCount(2, 'data');

        $this->postJson('/api/v1/announcements/read-all')->assertOk()->assertJsonPath('data.unread', 0);
        $this->getJson('/api/v1/announcements/unread-count')->assertJsonPath('data.unread', 0);
        $this->assertSame(3, DB::table('announcement_reads')->where('user_id', $this->student->id)->count());

        $this->actingAs($this->admin)->getJson("/api/v1/admin/announcements/{$first->id}")->assertJsonPath('data.reads', 1);
    }

    public function test_student_list_is_paginated_newest_first(): void
    {
        foreach (range(1, 12) as $i) {
            Announcement::factory()->create(['title' => "Notice {$i}", 'status' => Announcement::PUBLISHED, 'published_at' => now()->subHours(20 - $i)]);
        }

        $this->actingAs($this->student)->getJson('/api/v1/announcements?perPage=5&page=1')
            ->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('data.0.title', 'Notice 12')
            ->assertJsonPath('meta.total', 12);
        $this->getJson('/api/v1/announcements?perPage=5&page=3')->assertJsonCount(2, 'data')->assertJsonPath('data.1.title', 'Notice 1');
    }

    public function test_unpublish_edit_and_delete(): void
    {
        $announcement = Announcement::factory()->published()->create();
        DB::table('announcement_reads')->insert(['announcement_id' => $announcement->id, 'user_id' => $this->student->id, 'read_at' => now()]);

        $this->actingAs($this->admin)->postJson("/api/v1/admin/announcements/{$announcement->id}/unpublish")->assertOk()->assertJsonPath('data.state', 'unpublished');
        $this->actingAs($this->student)->getJson("/api/v1/announcements/{$announcement->id}")->assertNotFound();
        $this->postJson("/api/v1/announcements/{$announcement->id}/read")->assertNotFound();

        $this->actingAs($this->admin)->putJson("/api/v1/admin/announcements/{$announcement->id}", $this->payload(['title' => 'Edited title', 'priority' => 'urgent', 'action' => 'publish']))
            ->assertOk()
            ->assertJsonPath('data.title', 'Edited title')
            ->assertJsonPath('data.priority', 'urgent')
            ->assertJsonPath('data.state', 'live')
            ->assertJsonPath('data.updatedBy', $this->admin->name);

        $this->deleteJson("/api/v1/admin/announcements/{$announcement->id}")->assertNoContent();
        $this->assertModelMissing($announcement);
        $this->assertSame(0, DB::table('announcement_reads')->count());
    }

    public function test_only_permitted_staff_manage_announcements(): void
    {
        $announcement = Announcement::factory()->create();

        $this->actingAs($this->student)->getJson('/api/v1/admin/announcements')->assertForbidden();
        $this->postJson('/api/v1/admin/announcements', $this->payload())->assertForbidden();

        $this->actingAs(User::factory()->reviewer()->create())->getJson('/api/v1/admin/announcements')->assertForbidden();

        StaffRole::query()->create(['key' => 'news_reader', 'name' => 'News reader', 'access' => ['announcements' => ['view']]]);
        $reader = User::factory()->create(['role' => 'news_reader']);
        $this->actingAs($reader)->getJson('/api/v1/admin/announcements')->assertOk();
        $this->postJson('/api/v1/admin/announcements', $this->payload())->assertForbidden();
        $this->postJson("/api/v1/admin/announcements/{$announcement->id}/publish")->assertForbidden();
        $this->deleteJson("/api/v1/admin/announcements/{$announcement->id}")->assertForbidden();

        // An admin opening the student page does not count as a student read.
        $live = Announcement::factory()->published()->create();
        $this->actingAs($this->admin)->postJson("/api/v1/announcements/{$live->id}/read")->assertOk();
        $this->assertSame(0, DB::table('announcement_reads')->count());
    }

    public function test_admin_targets_school_class_or_entrance_exam(): void
    {
        $this->seed(CatalogSeeder::class);
        $class10 = SchoolClass::query()->where('level', 10)->value('id');
        $neet = EntranceExam::query()->where('slug', 'neet')->value('id');

        $this->actingAs($this->admin)->getJson('/api/v1/admin/announcements/audiences')
            ->assertOk()
            ->assertJsonFragment(['id' => $class10, 'name' => SchoolClass::query()->whereKey($class10)->value('name'), 'isActive' => true])
            ->assertJsonFragment(['id' => $neet, 'name' => 'NEET', 'isActive' => true]);

        $this->postJson('/api/v1/admin/announcements', $this->payload(['audience' => 'class', 'classId' => $class10, 'examId' => $neet]))
            ->assertCreated()
            ->assertJsonPath('data.audience', 'class')
            ->assertJsonPath('data.classId', $class10)
            ->assertJsonPath('data.examId', null)
            ->assertJsonPath('data.audienceLabel', 'School · '.SchoolClass::query()->whereKey($class10)->value('name'));

        $this->postJson('/api/v1/admin/announcements', $this->payload(['audience' => 'entrance']))
            ->assertCreated()
            ->assertJsonPath('data.examId', null)
            ->assertJsonPath('data.audienceLabel', 'Entrance · All exams');

        $this->postJson('/api/v1/admin/announcements', $this->payload(['audience' => 'school', 'classId' => 999999]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['audience']);
        $this->postJson('/api/v1/admin/announcements', $this->payload(['audience' => 'class', 'classId' => 999999]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['classId']);
    }

    public function test_students_see_only_announcements_for_their_class_or_exam(): void
    {
        $this->seed(CatalogSeeder::class);
        $class10 = SchoolClass::query()->where('level', 10)->value('id');
        $class12 = SchoolClass::query()->where('level', 12)->value('id');
        $neet = EntranceExam::query()->where('slug', 'neet')->value('id');
        $jee = EntranceExam::query()->where('slug', 'jee-main')->value('id');

        $everyone = Announcement::factory()->published()->create(['title' => 'Everyone']);
        $allSchool = Announcement::factory()->published()->forClass()->create(['title' => 'All school']);
        $forClass10 = Announcement::factory()->published()->forClass($class10)->create(['title' => 'Class 10']);
        $forClass12 = Announcement::factory()->published()->forClass($class12)->create(['title' => 'Class 12']);
        $allEntrance = Announcement::factory()->published()->forExam()->create(['title' => 'All entrance']);
        $forNeet = Announcement::factory()->published()->forExam($neet)->create(['title' => 'NEET']);
        Announcement::factory()->published()->forExam($jee)->create(['title' => 'JEE']);

        $schoolStudent = User::factory()->create();
        $schoolStudent->profile()->create(['current_class' => 10]);
        $titles = fn (User $u, array $headers = []) => collect($this->actingAs($u)->getJson('/api/v1/announcements?perPage=50', $headers)->assertOk()->json('data'))->pluck('title')->sort()->values()->all();

        $this->assertSame(['All school', 'Class 10', 'Everyone'], $titles($schoolStudent));
        $this->actingAs($schoolStudent)->getJson('/api/v1/announcements/unread-count')->assertJsonPath('data.unread', 3);
        $this->getJson("/api/v1/announcements/{$forClass12->id}")->assertNotFound();
        $this->postJson("/api/v1/announcements/{$forNeet->id}/read")->assertNotFound();
        $this->postJson('/api/v1/announcements/read-all')->assertOk();
        $this->assertEqualsCanonicalizing([$everyone->id, $allSchool->id, $forClass10->id], DB::table('announcement_reads')->where('user_id', $schoolStudent->id)->pluck('announcement_id')->all());

        // A NEET student who also bought a Class 12 package gets both sides; on the Entrance site only the exam side.
        $both = User::factory()->create();
        $both->profile()->create(['target_exam' => 'NEET']);
        Subscription::query()->create(['user_id' => $both->id, 'class_id' => $class12, 'plan_name' => 'Class 12', 'amount' => 99, 'test_count' => 10, 'status' => Subscription::ACTIVE, 'starts_at' => now()->subDay()]);
        $this->assertSame(['All entrance', 'All school', 'Class 12', 'Everyone', 'NEET'], $titles($both));
        $this->assertSame(['All entrance', 'Everyone', 'NEET'], $titles($both, ['Origin' => 'http://entrance.skillsphere.test:3000']));
        $this->assertSame(['All school', 'Class 12', 'Everyone'], $titles($both, ['Origin' => 'http://class.skillsphere.test:3000']));

        // No class or exam yet: only the ones for everyone.
        $this->assertSame(['Everyone'], $titles($this->student));
    }

    public function test_admin_adds_replaces_and_removes_a_photo(): void
    {
        Storage::fake('public');
        $announcement = Announcement::factory()->published()->create();

        $this->actingAs($this->admin)->postJson("/api/v1/admin/announcements/{$announcement->id}/image", ['image' => UploadedFile::fake()->create('notes.pdf', 10, 'application/pdf')])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['image']);
        $this->postJson("/api/v1/admin/announcements/{$announcement->id}/image", ['image' => UploadedFile::fake()->image('big.jpg')->size(6000)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['image' => 'The photo must be 5 MB or smaller.']);

        $this->postJson("/api/v1/admin/announcements/{$announcement->id}/image", ['image' => UploadedFile::fake()->image('poster.jpg', 600, 2400)])->assertOk();
        $first = $announcement->fresh()->image_path;
        Storage::disk('public')->assertExists($first);
        $this->assertStringStartsWith('announcements/', $first);

        $this->actingAs($this->student)->getJson("/api/v1/announcements/{$announcement->id}")
            ->assertOk()
            ->assertJsonPath('data.imageUrl', Storage::disk('public')->url($first));

        // A new photo replaces the old file; removing it deletes the file.
        $this->actingAs($this->admin)->postJson("/api/v1/admin/announcements/{$announcement->id}/image", ['image' => UploadedFile::fake()->image('new.png')])->assertOk();
        $second = $announcement->fresh()->image_path;
        Storage::disk('public')->assertMissing($first);
        $this->deleteJson("/api/v1/admin/announcements/{$announcement->id}/image")->assertOk()->assertJsonPath('data.imageUrl', null);
        Storage::disk('public')->assertMissing($second);

        // Deleting the announcement deletes its photo too.
        $this->postJson("/api/v1/admin/announcements/{$announcement->id}/image", ['image' => UploadedFile::fake()->image('again.webp')])->assertOk();
        $third = $announcement->fresh()->image_path;
        $this->deleteJson("/api/v1/admin/announcements/{$announcement->id}")->assertNoContent();
        Storage::disk('public')->assertMissing($third);

        $this->actingAs($this->student)->postJson("/api/v1/admin/announcements/{$announcement->id}/image", ['image' => UploadedFile::fake()->image('x.jpg')])->assertForbidden();
    }

    public function test_notes_module_is_gone(): void
    {
        $this->assertFalse(Schema::hasTable('notes'));
        $this->actingAs($this->student)->getJson('/api/v1/notes')->assertNotFound();
        $this->actingAs($this->admin)->getJson('/api/v1/admin/notes')->assertNotFound();
        $this->assertArrayNotHasKey('notes', config('permissions.sections'));
        $this->assertArrayNotHasKey('notes', StaffRole::findByKey('content_manager')->access);
    }

    public function test_removing_notes_cleans_access_packages_and_messages(): void
    {
        $migration = require database_path('migrations/2026_12_22_100000_remove_notes_module.php');
        $migration->down();
        $this->assertTrue(Schema::hasTable('notes'));

        $role = StaffRole::query()->create(['key' => 'notes_desk', 'name' => 'Notes desk', 'access' => ['notes' => ['view', 'add'], 'catalog' => ['view']]]);
        $member = User::factory()->create(['role' => 'notes_desk']);
        $member->forceFill(['permissions' => ['notes' => ['view'], 'questions' => ['view']]])->save();
        $plan = Plan::query()->create(['category' => Plan::CLASS_WISE, 'name' => 'Class 12 Basic', 'description' => 'Class 12 Basic package with 30 tests & notes', 'price' => 99, 'test_count' => 30, 'features' => ['Chapter-wise notes', 'Step-by-step detailed solutions'], 'is_active' => true]);
        $this->student->notify(new StudentMessage('notes', 'New notes', 'Open them.', '/notes'));
        $this->student->notify(new StudentMessage('package', 'Package approved', 'Enjoy.', '/subscription'));

        $migration->up();

        $this->assertFalse(Schema::hasTable('notes'));
        $this->assertSame(['catalog' => ['view']], $role->fresh()->access);
        $this->assertSame(['questions' => ['view']], $member->fresh()->permissions);
        $this->assertSame(['Step-by-step detailed solutions'], $plan->fresh()->features);
        $this->assertSame('Class 12 Basic package with 30 tests', $plan->fresh()->description);
        $this->assertSame(['package'], $this->student->notifications()->get()->pluck('data.kind')->all());
    }
}
