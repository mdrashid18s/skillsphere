<?php

namespace Database\Factories;

use App\Models\Question;
use Illuminate\Database\Eloquent\Factories\Factory;

/** Placeholder questions for local development and tests. Text is prefixed "[Sample]". */
class QuestionFactory extends Factory
{
    protected $model = Question::class;

    public function definition(): array
    {
        $a = $this->faker->numberBetween(2, 20);
        $b = $this->faker->numberBetween(2, 20);

        return [
            'difficulty' => $this->faker->randomElement(['easy', 'easy', 'medium', 'medium', 'medium', 'hard']),
            'text' => "[Sample] What is {$a} × {$b}? (ref ".$this->faker->unique()->numerify('#######').')',
            'explanation' => "{$a} × {$b} = ".($a * $b).'.',
            'marks' => 4,
            'status' => 'active',
        ];
    }

    public function configure(): static
    {
        return $this->afterCreating(function (Question $q) {
            preg_match('/(\d+) × (\d+)/', $q->text, $m);
            $answer = (int) $m[1] * (int) $m[2];
            $values = [$answer, $answer + (int) $m[1], $answer - 1, $answer + 100]; // distinct for a ∈ [2, 20]
            $correct = $this->faker->randomElement(['A', 'B', 'C', 'D']);
            $wrong = array_slice($values, 1);
            foreach (['A', 'B', 'C', 'D'] as $label) {
                $q->options()->create(['label' => $label, 'text' => (string) ($label === $correct ? $answer : array_shift($wrong)), 'is_correct' => $label === $correct]);
            }
        });
    }
}
