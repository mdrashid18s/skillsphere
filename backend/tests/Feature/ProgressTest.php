<?php

namespace Tests\Feature;

use App\Models\Board;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\TestAttempt;
use App\Models\TestResult;
use App\Models\User;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProgressTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
    }

    /** Take the Class 12 projectile-motion test, answering the first $right questions correctly. */
    private function takeTest(User $student, int $right): string
    {
        $sub = $this->subtopicOf('projectile-motion', 12);
        $id = $this->actingAs($student)->postJson('/api/v1/attempts', [
            'category' => 'class',
            'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
            'subtopic_id' => $sub->id,
        ])->assertCreated()->json('data.id');

        $attempt = TestAttempt::query()->where('public_id', $id)->firstOrFail();
        foreach ($attempt->answers()->with('question.options')->get()->take($right) as $row) {
            $this->putJson("/api/v1/attempts/{$id}/answers/{$row->question_id}", ['selected_option' => $row->displayKeyFor($row->question->correctLabel()), 'marked_for_review' => false, 'time_spent' => 5])->assertOk();
        }
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();

        return $id;
    }

    public function test_progress_shows_rank_subjects_and_the_class_average_of_each_test(): void
    {
        $me = $this->withPackages(User::factory()->create());
        $other = $this->withPackages(User::factory()->create());
        $this->takeTest($other, 40); // 160 / 200 = 80%
        $this->takeTest($me, 10);    // 40 / 200 = 20%

        $data = $this->actingAs($me)->getJson('/api/v1/progress')->assertOk()->json('data');

        $this->assertSame('Class 12', $data['course']['name']);
        $this->assertEquals(20, $data['overall']['score']);
        $this->assertSame('attention', $data['overall']['band']);
        $this->assertSame(['position' => 2, 'of' => 2], $data['rank']);
        $this->assertSame(1, $data['completed']);
        $this->assertEquals(80, $data['tests'][0]['classAverage']);
        $this->assertEquals(20, $data['tests'][0]['score']);
        $this->assertCount(1, $data['subjects']);
        $this->assertSame($data['subjects'][0]['name'], $data['focus']['subject']);
    }

    public function test_skill_history_carries_the_class_average_at_each_test(): void
    {
        $me = $this->withPackages(User::factory()->create());
        $other = $this->withPackages(User::factory()->create());
        $this->takeTest($me, 10);     // nobody else yet
        $this->travel(1)->minutes();
        $this->takeTest($other, 40);
        $this->travel(1)->minutes();
        $this->takeTest($me, 20);

        $history = $this->actingAs($me)->getJson('/api/v1/skill-score')->assertOk()->json('data.history');
        $otherScore = TestResult::query()->where('user_id', $other->id)->value('overall_skill_score');

        $this->assertNull($history[0]['classAverage']);
        $this->assertSame($otherScore, $history[1]['classAverage']);
    }

    public function test_subject_detail_lists_topics_with_the_class_average(): void
    {
        $me = $this->withPackages(User::factory()->create());
        $other = $this->withPackages(User::factory()->create());
        $this->takeTest($other, 50); // every answer right: 100%
        $this->takeTest($me, 0);     // nothing answered

        $subjectId = $this->subtopicOf('projectile-motion', 12)->topic->subject_id;
        $data = $this->actingAs($me)->getJson("/api/v1/progress/subjects/{$subjectId}")->assertOk()->json('data');

        $this->assertSame(1, $data['tests']);
        $this->assertSame(0, $data['questions']); // nothing answered, so no topics yet
        $this->assertGreaterThan(0, $data['questionsTotal']); // … out of every question in that test
        $this->assertSame([], $data['topics']);

        // The other student sees their topics, and no class average (nobody else answered).
        $theirs = $this->actingAs($other)->getJson("/api/v1/progress/subjects/{$subjectId}")->assertOk()->json('data');
        $this->assertNotEmpty($theirs['topics']);
        $this->assertSame('proficient', $theirs['topics'][0]['band']);
        $this->assertNull($theirs['topics'][0]['classAverage']);
    }

    public function test_a_test_report_compares_the_student_with_everyone_who_sat_it(): void
    {
        $me = $this->withPackages(User::factory()->create());
        $other = $this->withPackages(User::factory()->create());
        $this->takeTest($other, 40);      // 80%
        $id = $this->takeTest($me, 10);   // 20%

        $data = $this->actingAs($me)->getJson("/api/v1/results/{$id}/compare")->assertOk()->json('data');

        $this->assertEquals(20, $data['score']);
        $this->assertEquals(['count' => 2, 'lowest' => 20, 'average' => 50, 'highest' => 80], $data['peers']);
        $this->assertSame(['position' => 2, 'of' => 2], $data['rank']);
        $this->assertSame(1, $data['myBand']);            // 20–40%
        $this->assertSame(1, $data['distribution'][1]['count']);
        $this->assertSame(1, $data['distribution'][4]['count']);
        $this->assertSame(40, $data['missed']);           // 10 right out of 50
        $this->assertNotEmpty($data['focus']);

        // Detailed report: one cohort entry per question (shares add up to 100%), topics with cohort and target.
        $this->assertCount(50, $data['questionStats']);
        $withCohort = collect($data['questionStats'])->pluck('cohort')->filter();
        $this->assertNotEmpty($withCohort, 'the other student answered some of the same questions');
        $withCohort->each(fn ($c) => $this->assertEqualsWithDelta(100, $c['right'] + $c['wrong'] + $c['blank'], 0.2));
        $this->assertNotEmpty($data['topics']);
        foreach ($data['topics'] as $topic) {
            $this->assertArrayHasKey('cohort', $topic);
            if ($topic['cohort'] !== null) {
                $this->assertSame((int) round($topic['cohort'] * $topic['total'] / 100), $topic['target']);
            }
        }

        // Someone else's report is not visible.
        $this->actingAs($other)->getJson("/api/v1/results/{$id}/compare")->assertNotFound();
    }

    public function test_progress_follows_the_course_chosen_in_the_profile(): void
    {
        $me = $this->withPackages(User::factory()->create());
        $this->takeTest($me, 10); // a Class 12 test

        $me->profile()->updateOrCreate([], ['current_class' => 12]);
        $this->actingAs($me)->getJson('/api/v1/progress')->assertOk()
            ->assertJsonPath('data.course.name', 'Class 12')->assertJsonPath('data.completed', 1);

        // Switched to a class with no tests yet: that class is shown (empty), never another course's tests.
        $me->profile()->update(['current_class' => 8]);
        $this->actingAs($me->fresh())->getJson('/api/v1/progress')->assertOk()
            ->assertJsonPath('data.course.name', SchoolClass::query()->where('level', 8)->value('name'))
            ->assertJsonPath('data.completed', 0);

        // A profile course that has tests is shown as it is, with no note.
        $me->profile()->update(['current_class' => 12]);
        $this->actingAs($me->fresh())->getJson('/api/v1/progress')->assertOk()
            ->assertJsonPath('data.course.name', 'Class 12')
            ->assertJsonPath('data.course.profileCourse', null);
    }

    public function test_student_switches_between_their_courses_in_the_profile(): void
    {
        $me = $this->withPackages(User::factory()->create());
        $this->takeTest($me, 10); // a Class 12 test
        $me->profile()->updateOrCreate([], ['current_class' => 12, 'target_exam' => 'NEET']);
        $neet = (string) EntranceExam::query()->where('short_name', 'NEET')->value('id');

        $courses = $this->actingAs($me)->getJson('/api/v1/profile/courses')->assertOk()->json('data');
        $this->assertSame(['Class 12', 'NEET'], array_column($courses, 'name'));
        $this->assertSame([true, false], array_column($courses, 'active'));
        $this->assertSame(1, $courses[0]['tests']);

        // Switch to NEET: the portal shows NEET (no tests yet), and the switch remembers it.
        $this->putJson('/api/v1/profile/course', ['category' => 'entrance', 'id' => $neet])->assertOk()
            ->assertJsonPath('data.session.profile.activeTrack', 'exam')
            ->assertJsonPath('data.courses.1.active', true);
        $this->actingAs($me->fresh())->getJson('/api/v1/progress')->assertOk()
            ->assertJsonPath('data.course.name', 'NEET')->assertJsonPath('data.completed', 0);

        // Back to Class 12; a course that isn't theirs can't be picked.
        $class12 = $courses[0]['id'];
        $this->putJson('/api/v1/profile/course', ['category' => 'class', 'id' => $class12])->assertOk();
        $this->actingAs($me->fresh())->getJson('/api/v1/progress')->assertJsonPath('data.course.name', 'Class 12')->assertJsonPath('data.completed', 1);
        $jee = EntranceExam::query()->where('short_name', '!=', 'NEET')->value('id');
        $this->putJson('/api/v1/profile/course', ['category' => 'entrance', 'id' => $jee])->assertUnprocessable();
    }

    public function test_the_classes_and_entrance_sites_each_show_their_own_kind_of_course(): void
    {
        $me = $this->withPackages(User::factory()->create());
        $this->takeTest($me, 10); // a Class 12 test
        // Switched to NEET on the main site.
        $me->profile()->updateOrCreate([], ['current_class' => 12, 'target_exam' => 'NEET', 'active_track' => 'exam']);
        $this->actingAs($me->fresh());
        $classes = ['Origin' => 'http://class.skillsphere.test:3000'];
        $entrance = ['Origin' => 'http://entrance.skillsphere.test:3000'];

        // The Classes site shows the class, whatever the switch says; the Entrance site the exam.
        $this->getJson('/api/v1/progress', $classes)->assertOk()->assertJsonPath('data.course.name', 'Class 12')->assertJsonPath('data.completed', 1);
        $this->getJson('/api/v1/attempts', $classes)->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/progress', $entrance)->assertOk()->assertJsonPath('data.course.name', 'NEET');
        $this->getJson('/api/v1/attempts', $entrance)->assertOk()->assertJsonCount(0, 'data');
        // The main site (localhost, or no origin) keeps the switch.
        $this->getJson('/api/v1/progress')->assertJsonPath('data.course.name', 'NEET');
        $this->getJson('/api/v1/progress', ['Origin' => 'http://localhost:3000'])->assertJsonPath('data.course.name', 'NEET');

        // The course switch lists, and switches to, only that site's kind.
        $this->assertSame(['Class 12'], array_column($this->getJson('/api/v1/profile/courses', $classes)->json('data'), 'name'));
        $this->assertSame(['NEET'], array_column($this->getJson('/api/v1/profile/courses', $entrance)->json('data'), 'name'));
        $neet = (string) EntranceExam::query()->where('short_name', 'NEET')->value('id');
        $this->putJson('/api/v1/profile/course', ['category' => 'entrance', 'id' => $neet], $classes)->assertUnprocessable();

        // A test of the other kind can't be started on a section site (checked by the API, not only the page).
        $this->postJson('/api/v1/attempts', ['category' => 'entrance', 'exam_id' => $neet], $classes)->assertForbidden()->assertJsonPath('code', 'other_section');

        // No exam chosen yet: the Entrance site has no course to show rather than the class.
        $me->profile()->update(['target_exam' => null, 'active_track' => 'class']);
        $this->actingAs($me->fresh())->getJson('/api/v1/progress', $entrance)->assertOk()->assertJsonPath('data.course', null);
    }

    public function test_topic_mistakes_list_wrong_and_unanswered_questions_with_the_right_answer(): void
    {
        $me = $this->withPackages(User::factory()->create());
        $sub = $this->subtopicOf('projectile-motion', 12);
        $id = $this->actingAs($me)->postJson('/api/v1/attempts', [
            'category' => 'class',
            'class_id' => SchoolClass::query()->where('level', 12)->value('id'),
            'board_id' => Board::query()->value('id'),
            'subject_id' => $sub->topic->subject_id,
            'topic_id' => $sub->topic_id,
            'subtopic_id' => $sub->id,
        ])->assertCreated()->json('data.id');

        // In this topic: one answered right, one answered wrong, the rest left blank.
        $attempt = TestAttempt::query()->where('public_id', $id)->firstOrFail();
        $mine = $attempt->answers()->with('question.options', 'question.subtopic')->get()->filter(fn ($a) => $a->question->subtopic->topic_id === $sub->topic_id)->values();
        [$right, $wrong] = [$mine[0], $mine[1]];
        $this->putJson("/api/v1/attempts/{$id}/answers/{$right->question_id}", ['selected_option' => $right->displayKeyFor($right->question->correctLabel()), 'marked_for_review' => false, 'time_spent' => 5])->assertOk();
        $wrongKey = collect(['A', 'B', 'C', 'D'])->first(fn ($k) => $k !== $wrong->displayKeyFor($wrong->question->correctLabel()));
        $this->putJson("/api/v1/attempts/{$id}/answers/{$wrong->question_id}", ['selected_option' => $wrongKey, 'marked_for_review' => false, 'time_spent' => 5])->assertOk();
        $this->postJson("/api/v1/attempts/{$id}/submit")->assertOk();

        $data = $this->getJson("/api/v1/progress/topics/{$sub->topic_id}/mistakes")->assertOk()->json('data');

        $this->assertSame(['tests' => 1, 'total' => $mine->count(), 'correct' => 1, 'wrong' => 1, 'unanswered' => $mine->count() - 2], $data['counts']);
        $this->assertCount($mine->count(), $data['questions']); // every question, the right one too
        $byStatus = collect($data['questions'])->countBy('status')->all();
        $this->assertSame(['correct' => 1, 'wrong' => 1, 'unanswered' => $mine->count() - 2], array_merge(['correct' => 0, 'wrong' => 0, 'unanswered' => 0], $byStatus));
        $this->assertSame('correct', collect($data['questions'])->firstWhere('id', (string) $right->question_id)['status']);
        $w = collect($data['questions'])->firstWhere('id', (string) $wrong->question_id);
        $this->assertSame('wrong', $w['status']);
        $this->assertSame($wrongKey, $w['selected']);
        $this->assertNotSame($wrongKey, $w['correctOption']);
        $this->assertSame($id, $w['attemptId']);

        // Another student sees only their own (none).
        $this->actingAs(User::factory()->create())->getJson("/api/v1/progress/topics/{$sub->topic_id}/mistakes")->assertOk()
            ->assertJsonPath('data.counts.total', 0)->assertJsonCount(0, 'data.questions');
    }

    public function test_the_leaderboard_opens_on_the_profile_course(): void
    {
        $me = $this->withPackages(User::factory()->create());
        $this->takeTest($me, 10); // a Class 12 test

        $me->profile()->updateOrCreate([], ['current_class' => 12, 'active_track' => 'class']);
        $this->actingAs($me->fresh())->getJson('/api/v1/leaderboard?period=all')->assertOk()
            ->assertJsonPath('data.selected.name', 'Class 12')->assertJsonPath('data.me.rank', 1);

        $me->profile()->update(['current_class' => 8]);
        $this->actingAs($me->fresh())->getJson('/api/v1/leaderboard?period=all')->assertOk()
            ->assertJsonPath('data.selected.name', SchoolClass::query()->where('level', 8)->value('name'))
            ->assertJsonPath('data.me', null);
    }

    public function test_my_tests_lists_only_the_profile_course(): void
    {
        $me = $this->withPackages(User::factory()->create());
        $this->takeTest($me, 10); // a Class 12 test

        $me->profile()->updateOrCreate([], ['current_class' => 12, 'active_track' => 'class']);
        $this->actingAs($me->fresh())->getJson('/api/v1/attempts')->assertOk()->assertJsonCount(1, 'data');

        // Class 8 chosen in the profile: the Class 12 test is not listed.
        $me->profile()->update(['current_class' => 8]);
        $this->actingAs($me->fresh())->getJson('/api/v1/attempts')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_a_student_with_no_tests_gets_an_empty_progress(): void
    {
        $this->actingAs(User::factory()->create())->getJson('/api/v1/progress')->assertOk()
            ->assertJsonPath('data.course', null)->assertJsonPath('data.tests', []);
    }
}
