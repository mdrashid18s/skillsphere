<?php

namespace App\Services\Scoring;

use App\Models\SkillScore;
use App\Models\TestResult;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Progress summaries for the student's weekly digest and for the parent report the super admin
 * sends as a PDF on WhatsApp (Students → a student).
 */
class ParentReportService
{
    /**
     * The last 7 days.
     *
     * overall: the average marks % over all tests; overallChange: how much this week's tests moved it (points).
     *
     * @return array{tests: int, avgPercent: float, accuracy: float, overall: ?float, overallChange: ?float, skill: ?int, skillChange: ?int, weak: list<string>}
     */
    public function week(User $student): array
    {
        $since = now()->subDays(7);
        $week = $student->results()->where('created_at', '>=', $since)->orderBy('id')->get();
        $all = $student->results()->orderBy('id')->get(['id', 'score', 'max_score', 'created_at']);
        $before = $all->where('created_at', '<', $since);
        $skill = $this->skill($student);
        $first = $week->first();
        $overall = $all->isEmpty() ? null : $this->avgPercent($all);

        return [
            'tests' => $week->count(),
            'avgPercent' => $this->avgPercent($week),
            'accuracy' => round((float) $week->avg('accuracy'), 1),
            'overall' => $overall,
            'overallChange' => $week->isNotEmpty() && $before->isNotEmpty() && $overall !== null ? round($overall - $this->avgPercent($before), 1) : null,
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
                'percent' => round(InsightsService::percent($r), 1),
                'accuracy' => (float) $r->accuracy,
                'date' => $r->created_at->toIso8601String(),
            ])->values()->all(),
            'generatedAt' => now()->toIso8601String(),
        ];
    }

    private function skill(User $student): ?int
    {
        $skill = SkillScore::query()->where('user_id', $student->id)->where('level', SkillScore::OVERALL)->value('score');

        return $skill !== null ? (int) $skill : null;
    }

    /** @param  Collection<int, TestResult>  $results */
    private function avgPercent(Collection $results): float
    {
        return $results->count() ? round((float) $results->avg(fn ($r) => InsightsService::percent($r)), 1) : 0.0;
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
