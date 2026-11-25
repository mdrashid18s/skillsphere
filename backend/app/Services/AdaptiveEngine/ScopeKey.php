<?php

namespace App\Services\AdaptiveEngine;

use App\Models\Test;

/** Identifies an adaptive scope: Class/Exam + Subject + Topic + Subtopic. */
final class ScopeKey
{
    public function __construct(
        public readonly ?int $classId,
        public readonly ?int $examId,
        public readonly int $subjectId,
        public readonly int $topicId,
        public readonly int $subtopicId,
    ) {}

    public static function fromTest(Test $test): self
    {
        return new self($test->class_id, $test->entrance_exam_id, $test->subject_id, $test->topic_id, $test->subtopic_id);
    }

    public function toString(): string
    {
        $head = $this->classId ? "class:{$this->classId}" : "exam:{$this->examId}";

        return "{$head}|subject:{$this->subjectId}|topic:{$this->topicId}|subtopic:{$this->subtopicId}";
    }

    /** @return array<string, int|null> columns for difficulty_settings */
    public function columns(): array
    {
        return [
            'class_id' => $this->classId,
            'entrance_exam_id' => $this->examId,
            'subject_id' => $this->subjectId,
            'topic_id' => $this->topicId,
            'subtopic_id' => $this->subtopicId,
        ];
    }
}
