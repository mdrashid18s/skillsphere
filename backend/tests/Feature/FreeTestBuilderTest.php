<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\EntranceExam;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Test;
use App\Models\TestQuestion;
use App\Models\User;
use App\Services\Testing\FreeTestBuilder;
use App\Services\Testing\TestRules;
use Database\Seeders\CatalogSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FreeTestBuilderTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(8);
        // 20-question papers: the sample bank has enough questions of each subject for them.
        config(['course_settings.test_rules.total_questions' => 20]);
    }

    public function test_the_mix_is_60_hard_25_medium_15_easy_and_80_15_5_for_the_extra_tests(): void
    {
        $this->assertSame(['easy' => 3, 'medium' => 5, 'hard' => 12], FreeTestBuilder::split(20));
        $this->assertSame(['easy' => 7, 'medium' => 13, 'hard' => 30], FreeTestBuilder::split(50));
        $this->assertSame(['easy' => 2, 'medium' => 8, 'hard' => 40], FreeTestBuilder::split(50, FreeTestBuilder::HARD_MIX));
    }

    public function test_a_class_gets_one_free_test_per_main_subject(): void
    {
        $class12 = SchoolClass::query()->where('level', 12)->firstOrFail();
        $legacy = Test::query()->create([
            'is_admin_managed' => true, 'category_id' => Category::idFor(Category::CLASS_WISE), 'subject_id' => Question::query()->value('subject_id'),
            'topic_id' => Question::query()->value('topic_id'), 'subtopic_id' => Question::query()->value('subtopic_id'), 'mode' => Test::MODE_CENTRALIZED,
            'level' => Test::LEVEL_EASY, 'scope_key' => 'curated:free:1', 'title' => 'Old free test', 'status' => Test::STATUS_PUBLISHED,
            'access_type' => Test::ACCESS_FREE, 'total_questions' => 1, 'duration_minutes' => 10, 'marks_per_question' => 4, 'negative_marks' => 1,
        ]);
        // The mix check below needs a full set of each level in the first subject (the sample bank is random).
        $firstSubject = Subject::query()->where('class_id', $class12->id)->where('is_active', true)->orderBy('display_order')->orderBy('id')->firstOrFail();
        $sample = Question::query()->where('class_id', $class12->id)->where('subject_id', $firstSubject->id)->firstOrFail();
        foreach (FreeTestBuilder::split(20) as $difficulty => $count) {
            Question::factory()->count($count)->create([
                'category_id' => $sample->category_id, 'class_id' => $class12->id, 'subject_id' => $firstSubject->id,
                'topic_id' => $sample->topic_id, 'subtopic_id' => $sample->subtopic_id, 'difficulty' => $difficulty,
            ]);
        }

        $this->artisan('tests:build-free')->assertSuccessful();

        $tests = Test::query()->where('class_id', $class12->id)->where('access_type', Test::ACCESS_FREE)->orderBy('id')->get();
        $subjects = Subject::query()->where('class_id', $class12->id)->where('is_active', true)->orderBy('display_order')->orderBy('id')->pluck('name')->take(5)->all();
        $this->assertCount(5, $tests);
        // One test per subject; a class with fewer than 5 subjects fills up with hard tests of its first subject.
        $expected = array_map(fn (int $n) => 'Free Test '.$n.' · '.($subjects[$n - 1] ?? $subjects[0].' (Hard)'), range(1, 5));
        $this->assertSame($expected, $tests->pluck('title')->all());

        $rules = app(TestRules::class)->get($class12->id);
        $split = FreeTestBuilder::split($rules['total_questions']);
        $rank = ['easy' => 0, 'medium' => 1, 'hard' => 2];
        foreach ($tests as $i => $test) {
            $this->assertSame(Test::STATUS_PUBLISHED, $test->status);
            $questions = $test->curatedQuestions()->orderByPivot('position')->get();
            $this->assertCount($rules['total_questions'], $questions);
            // One subject per test, all from Class 12, easy → medium → hard.
            $this->assertSame([$test->subject_id], $questions->pluck('subject_id')->unique()->values()->all());
            $this->assertSame([$class12->id], $questions->pluck('class_id')->unique()->values()->all());
            $order = $questions->map(fn ($q) => $rank[$q->difficulty])->all();
            $sorted = $order;
            sort($sorted);
            $this->assertSame($sorted, $order);
            if ($i === 0) {
                $this->assertSame($split, ['easy' => $questions->where('difficulty', 'easy')->count(), 'medium' => $questions->where('difficulty', 'medium')->count(), 'hard' => $questions->where('difficulty', 'hard')->count()]);
            }
        }
        $this->assertCount(min(5, count($subjects)), $tests->pluck('subject_id')->unique());

        // The old platform-wide test nobody took is removed. Running it again makes nothing new.
        $this->assertNull($legacy->fresh());
        $before = Test::query()->count();
        $this->artisan('tests:build-free')->assertSuccessful();
        $this->assertSame($before, Test::query()->count());
    }

    public function test_optional_languages_are_left_out_when_a_class_has_more_than_five_subjects(): void
    {
        $class10 = SchoolClass::query()->where('level', 10)->firstOrFail();
        app(FreeTestBuilder::class)->buildFor($class10);

        $slugs = Test::query()->where('class_id', $class10->id)->with('subject')->get()->pluck('subject.slug');
        $this->assertCount(5, $slugs);
        $this->assertNotContains('urdu', $slugs);
        $this->assertNotContains('sanskrit', $slugs);
    }

    public function test_an_exam_with_three_subjects_gets_two_hard_tests_of_its_main_subject(): void
    {
        $neet = EntranceExam::query()->where('slug', 'neet')->firstOrFail();
        // Enough hard Biology questions for the two extra tests (the sample bank is small).
        $bio = Question::query()->where('entrance_exam_id', $neet->id)->whereHas('subject', fn ($q) => $q->where('slug', 'biology'))->firstOrFail();
        Question::factory()->count(40)->create([
            'category_id' => $bio->category_id, 'entrance_exam_id' => $neet->id, 'subject_id' => $bio->subject_id,
            'topic_id' => $bio->topic_id, 'subtopic_id' => $bio->subtopic_id, 'difficulty' => 'hard',
        ]);
        app(FreeTestBuilder::class)->buildFor($neet);

        $tests = Test::query()->where('entrance_exam_id', $neet->id)->with('subject')->orderBy('id')->get();
        $this->assertCount(5, $tests);
        $this->assertSame(['biology', 'biology'], $tests->slice(3)->pluck('subject.slug')->values()->all());
        $this->assertStringEndsWith('(Hard)', $tests[3]->title);
        $this->assertSame(3, $tests->take(3)->pluck('subject_id')->unique()->count());

        // The extra tests are harder (80% hard), and no question repeats across the five.
        $hard = $tests[3]->curatedQuestions()->where('difficulty', 'hard')->count();
        $this->assertGreaterThan($tests[0]->curatedQuestions()->where('difficulty', 'hard')->count(), $hard);
        $all = TestQuestion::query()->whereIn('test_id', $tests->modelKeys())->pluck('question_id');
        $this->assertSame($all->count(), $all->unique()->count());
    }

    public function test_a_student_sees_only_the_free_tests_of_their_own_course(): void
    {
        app(FreeTestBuilder::class)->buildAll();
        $student = User::factory()->create();
        $student->profile()->updateOrCreate([], ['current_class' => 12]);

        $free = $this->actingAs($student)->getJson('/api/v1/published-tests')->assertOk()->json('data.freeTests');

        $this->assertCount(5, $free);
        $this->assertSame(Test::query()->where('class_id', SchoolClass::query()->where('level', 12)->value('id'))->orderBy('id')->pluck('title')->all(), array_column($free, 'title'));
    }
}
