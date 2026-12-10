<?php

namespace Tests;

use App\Models\EntranceExam;
use App\Models\QuestionType;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\Subtopic;
use App\Models\User;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Question types are cached per request; a rolled-back test must not leave its settings behind.
        QuestionType::forgetCache();
    }

    /** A subtopic of a class's own subjects (by class level) or an exam's (by exam slug). */
    protected function subtopicOf(string $slug, ?int $classLevel = null, ?string $examSlug = null): Subtopic
    {
        return Subtopic::query()->where('slug', $slug)->with('topic.subject')
            ->whereHas('topic.subject', fn ($q) => $classLevel !== null
                ? $q->whereHas('schoolClass', fn ($c) => $c->where('level', $classLevel))
                : $q->whereHas('entranceExam', fn ($e) => $e->where('slug', $examSlug)))
            ->firstOrFail();
    }

    /**
     * Custom topic, practice and PYQ tests need a package: give the student an unlimited one (with PYQ)
     * for each of these classes (by level) and exams (by slug). By default Class 12, the class of the
     * sample questions.
     *
     * @param  list<int>  $classLevels
     * @param  list<string>  $examSlugs
     */
    protected function withPackages(User $student, array $classLevels = [12], array $examSlugs = []): User
    {
        $package = fn (array $course, string $name) => Subscription::query()->create($course + [
            'user_id' => $student->id,
            'plan_name' => $name,
            'amount' => 0,
            'test_count' => null,
            'includes_pyq' => true,
            'status' => Subscription::ACTIVE,
            'starts_at' => now()->subMinute(),
        ]);
        SchoolClass::query()->whereIn('level', $classLevels)->each(fn (SchoolClass $c) => $package(['class_id' => $c->id], "{$c->name} package"));
        EntranceExam::query()->whereIn('slug', $examSlugs)->each(fn (EntranceExam $e) => $package(['entrance_exam_id' => $e->id], "{$e->name} package"));

        return $student;
    }
}
