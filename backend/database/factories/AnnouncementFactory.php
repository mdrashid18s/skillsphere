<?php

namespace Database\Factories;

use App\Models\Announcement;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Announcement> */
class AnnouncementFactory extends Factory
{
    protected $model = Announcement::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'title' => fake()->sentence(4),
            'content' => fake()->paragraph(),
            'priority' => Announcement::NORMAL,
            'audience' => Announcement::FOR_ALL,
            'status' => Announcement::DRAFT,
            'published_at' => null,
            'expires_at' => null,
        ];
    }

    /** Out now, for every student. */
    public function published(): static
    {
        return $this->state(fn () => ['status' => Announcement::PUBLISHED, 'published_at' => now()->subMinute()]);
    }

    public function scheduled(): static
    {
        return $this->state(fn () => ['status' => Announcement::PUBLISHED, 'published_at' => now()->addDay()]);
    }

    public function expired(): static
    {
        return $this->state(fn () => ['status' => Announcement::PUBLISHED, 'published_at' => now()->subDays(3), 'expires_at' => now()->subDay()]);
    }

    /** For School students: one class, or every class with no id. */
    public function forClass(?int $classId = null): static
    {
        return $this->state(fn () => ['audience' => Announcement::FOR_CLASS, 'class_id' => $classId, 'entrance_exam_id' => null]);
    }

    /** For Entrance students: one exam, or every exam with no id. */
    public function forExam(?int $examId = null): static
    {
        return $this->state(fn () => ['audience' => Announcement::FOR_ENTRANCE, 'class_id' => null, 'entrance_exam_id' => $examId]);
    }

    public function unpublished(): static
    {
        return $this->state(fn () => ['status' => Announcement::UNPUBLISHED, 'published_at' => now()->subDay()]);
    }
}
