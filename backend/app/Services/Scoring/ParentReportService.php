<?php

namespace App\Services\Scoring;

use App\Models\SkillScore;
use App\Models\TestResult;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Progress summaries for the student's weekly digest and for parents
 * (weekly email + a private read-only page opened from a link).
 */
class ParentReportService
{
    /**
     * The last 7 days.
     *
     * @return array{tests: int, avgPercent: float, accuracy: float, skill: ?int, skillChange: ?int, weak: list<string>}
     */
    public function week(User $student): array
    {
        $week = $student->results()->where('created_at', '>=', now()->subDays(7))->orderBy('id')->get();
        $skill = $this->skill($student);
        $first = $week->first();

        return [
            'tests' => $week->count(),
            'avgPercent' => $this->avgPercent($week),
            'accuracy' => round((float) $week->avg('accuracy'), 1),
            'skill' => $skill,
            'skillChange' => $first && $skill !== null ? $skill - ((int) $first->overall_skill_score - (int) $first->skill_score_delta) : null,
            'weak' => $this->topics($week, 'improvements'),
        ];
    }

    /**
     * The full parent view: who, the week, the last 30 days and recent tests.
     *
     * @return array<string, mixed>
     */
    public function report(User $student): array
    {
        $student->loadMissing('profile');
        $month = $student->results()->with('attempt.test')->where('created_at', '>=', now()->subDays(30))->latest('id')->get();
        $all = $student->results()->count();

        return [
            'student' => [
                'firstName' => strtok($student->name, ' '),
                'class' => $student->profile?->current_class ? 'Class '.$student->profile->current_class : null,
                'targetExam' => $student->profile?->target_exam,
                'memberSince' => $student->created_at->toIso8601String(),
            ],
            'skill' => $this->skill($student),
            'week' => $this->week($student),
            'month' => [
                'tests' => $month->count(),
                'avgPercent' => $this->avgPercent($month),
                'accuracy' => round((float) $month->avg('accuracy'), 1),
                'minutes' => (int) round($month->sum('time_taken_seconds') / 60),
                'strong' => $this->topics($month, 'strengths'),
                'weak' => $this->topics($month, 'improvements'),
            ],
            'totalTests' => $all,
            'recent' => $month->take(8)->map(fn (TestResult $r) => [
                'title' => $r->attempt?->test?->title,
                'percent' => $r->max_score ? round($r->score / $r->max_score * 100, 1) : 0.0,
                'accuracy' => (float) $r->accuracy,
                'date' => $r->created_at->toIso8601String(),
            ])->values()->all(),
            'generatedAt' => now()->toIso8601String(),
        ];
    }

    /** The private link token, created on first use. */
    public function token(User $student, bool $rotate = false): string
    {
        $profile = $student->profile()->firstOrCreate([]);
        if ($rotate || ! $profile->parent_report_token) {
            $profile->forceFill(['parent_report_token' => Str::random(40)])->save();
        }

        return $profile->parent_report_token;
    }

    public function link(User $student): string
    {
        return rtrim((string) config('app.frontend_url'), '/').'/parent/'.$this->token($student);
    }

    private function skill(User $student): ?int
    {
        $skill = SkillScore::query()->where('user_id', $student->id)->where('level', SkillScore::OVERALL)->value('score');

        return $skill !== null ? (int) $skill : null;
    }

    /** @param  Collection<int, TestResult>  $results */
    private function avgPercent(Collection $results): float
    {
        return $results->count() ? round($results->avg(fn ($r) => $r->max_score ? $r->score / $r->max_score * 100 : 0), 1) : 0.0;
    }

    /**
     * The topics named most often in the results' strengths / improvements.
     *
     * @param  Collection<int, TestResult>  $results
     * @return list<string>
     */
    private function topics(Collection $results, string $field): array
    {
        return $results->flatMap(fn ($r) => $r->{$field} ?? [])
            ->map(fn ($x) => is_array($x) ? ($x['topic'] ?? $x['name'] ?? '') : (string) $x)
            ->filter()->countBy()->sortDesc()->keys()->take(3)->values()->all();
    }
}
