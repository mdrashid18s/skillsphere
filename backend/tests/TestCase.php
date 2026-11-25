<?php

namespace Tests;

use App\Models\Subtopic;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** A subtopic of a class's own subjects (by class level) or an exam's (by exam slug). */
    protected function subtopicOf(string $slug, ?int $classLevel = null, ?string $examSlug = null): Subtopic
    {
        return Subtopic::query()->where('slug', $slug)->with('topic.subject')
            ->whereHas('topic.subject', fn ($q) => $classLevel !== null
                ? $q->whereHas('schoolClass', fn ($c) => $c->where('level', $classLevel))
                : $q->whereHas('entranceExam', fn ($e) => $e->where('slug', $examSlug)))
            ->firstOrFail();
    }
}
