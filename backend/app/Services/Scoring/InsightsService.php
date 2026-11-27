<?php

namespace App\Services\Scoring;

use App\Models\SkillScore;
use App\Models\Subtopic;
use App\Models\TestResult;
use App\Models\User;
use App\Support\LocalTime;
use Illuminate\Support\Collection;

/** Read models for the student dashboard and the Skill Score page (GET /dashboard, GET /skill-score). */
class InsightsService
{
    public function __construct(private readonly SkillScoreService $skill) {}

    public function dashboard(User $user): array
    {
        $results = $this->results($user);
        $overall = $this->overall($user);
        $firstScore = $results->first()?->overall_skill_score ?? 0;
        $latestScore = $results->last()?->overall_skill_score ?? 0;
        $growthPercentage = ($results->count() > 1 && $firstScore > 0)
            ? (int) round((($latestScore - $firstScore) / $firstScore) * 100)
            : 0;

        $history = $results->map(function (TestResult $r, int $i) use ($results) {
            $prevScore = $i > 0 ? $results[$i - 1]->overall_skill_score : null;
            $diff = $prevScore !== null ? ($r->overall_skill_score - $prevScore) : 0;

            return [
                'testNumber' => $i + 1,
                'date' => $r->created_at->toIso8601String(),
                'score' => $r->overall_skill_score,
                'delta' => $diff,
                'accuracy' => (int) round($r->accuracy),
                'subject' => $r->attempt?->test?->subject?->name ?? 'General',
            ];
        })->values();
        $mastery = $this->mastery($user);

        $subjectIds = $results->pluck('attempt.test.subject_id')->unique();
        $totalSubtopics = Subtopic::query()->whereHas('topic', fn ($q) => $q->whereIn('subject_id', $subjectIds))->count();

        return [
            'isFirstTime' => $results->isEmpty(),
            'skillScore' => $overall,
            'skillScoreDelta' => (int) ($results->last()?->skill_score_delta ?? 0),
            'growthPercentage' => $growthPercentage,
            'testsCompleted' => $results->count(),
            'averageAccuracy' => (int) round($results->avg('accuracy') ?? 0),
            'weeklyGoal' => ['completed' => $results->where('created_at', '>=', LocalTime::now()->startOfWeek()->utc())->count(), 'target' => 3],
            'learningProgress' => $totalSubtopics ? (int) round($mastery->count() / $totalSubtopics * 100) : 0,
            'streakDays' => $this->streak($results),
            'recentResults' => [], // filled by controller from GET /attempts to avoid duplication
            'subjectPerformance' => $this->subjects($user, $results),
            'topicMastery' => $mastery->take(8)->values(),
            'skillHistory' => $history,
            'recommended' => $this->recommendations($results, $mastery),
        ];
    }

    public function skill(User $user): array
    {
        $results = $this->results($user);
        $recent = $results->take(-5);
        $avg = fn (string $k) => $recent->isEmpty() ? 0 : (int) round($recent->avg(fn ($r) => $r->components[$k] ?? 0) * 100);
        $overall = $this->overall($user);
        $firstScore = $results->first()?->overall_skill_score ?? 0;
        $latestScore = $results->last()?->overall_skill_score ?? 0;
        $growthPercentage = ($results->count() > 1 && $firstScore > 0)
            ? (int) round((($latestScore - $firstScore) / $firstScore) * 100)
            : 0;

        $history = $results->map(function (TestResult $r, int $i) use ($results) {
            $prevScore = $i > 0 ? $results[$i - 1]->overall_skill_score : null;
            $diff = $prevScore !== null ? ($r->overall_skill_score - $prevScore) : 0;

            return [
                'testNumber' => $i + 1,
                'date' => $r->created_at->toIso8601String(),
                'score' => $r->overall_skill_score,
                'delta' => $diff,
                'accuracy' => (int) round($r->accuracy),
                'subject' => $r->attempt?->test?->subject?->name ?? 'General',
            ];
        })->values();

        return [
            'overall' => $overall,
            'level' => SkillScoreService::level($overall / 10),
            'growthPercentage' => $growthPercentage,
            'accuracy' => $avg('accuracy'),
            'consistency' => $avg('consistency'),
            'speed' => $avg('speed'),
            'weights' => $this->skill->weights(),
            'subjects' => $this->subjects($user, $results),
            'topics' => $this->mastery($user)->values(),
            'history' => $history,
        ];
    }

    /** @return Collection<int, TestResult> oldest first */
    private function results(User $user): Collection
    {
        return TestResult::query()->with('attempt.test.subject')->where('user_id', $user->id)->oldest('id')->get();
    }

    private function overall(User $user): int
    {
        return (int) SkillScore::query()->where('user_id', $user->id)->where('level', SkillScore::OVERALL)->value('score');
    }

    private function mastery(User $user): Collection
    {
        return SkillScore::query()->with('subtopic.topic.subject')
            ->where('user_id', $user->id)->where('level', SkillScore::SUBTOPIC)
            ->orderByDesc('questions_attempted')->get()
            ->map(fn (SkillScore $s) => [
                'subject' => $s->subtopic->topic->subject->name,
                'topic' => $s->subtopic->name,
                'subtopicId' => (string) $s->subtopic_id,
                'mastery' => $s->score,
                'level' => SkillScoreService::level($s->score),
                'questionsAttempted' => $s->questions_attempted,
            ]);
    }

    private function subjects(User $user, Collection $results): array
    {
        $scores = SkillScore::query()->with('subject')->where('user_id', $user->id)->where('level', SkillScore::SUBJECT)->get();
        $monthAgo = now()->subDays(30);

        return $scores->map(function (SkillScore $s) use ($results, $monthAgo) {
            $own = $results->filter(fn ($r) => $r->attempt->test->subject_id === $s->subject_id);
            $old = $own->where('created_at', '<', $monthAgo);

            return [
                'subject' => $s->subject->name,
                'score' => $s->score,
                'accuracy' => (int) round($own->avg('accuracy') ?? 0),
                'testsTaken' => $own->count(),
                'trend' => $old->isEmpty() ? 0 : (int) round($s->score - $old->avg('test_skill_score')),
            ];
        })->values()->all();
    }

    private function streak(Collection $results): int
    {
        $days = $results->map(fn ($r) => LocalTime::date($r->created_at))->unique()->flip();
        $d = LocalTime::now();
        if (! isset($days[$d->toDateString()])) {
            $d = $d->subDay();
        }
        $n = 0;
        while (isset($days[$d->toDateString()])) {
            $n++;
            $d = $d->subDay();
        }

        return $n;
    }

    private function recommendations(Collection $results, Collection $mastery): array
    {
        $last = $results->last()?->attempt?->test;
        if (! $last) {
            return [];
        }
        $base = array_filter([
            'category' => $last->class_id ? 'class' : 'entrance',
            'classId' => $last->class_id ? (string) $last->class_id : null,
            'boardId' => $last->board_id ? (string) $last->board_id : null,
            'examId' => $last->entrance_exam_id ? (string) $last->entrance_exam_id : null,
        ]);
        $selection = function (int $subtopicId) use ($base) {
            $st = Subtopic::query()->with('topic')->find($subtopicId);

            return $st ? $base + ['subjectId' => (string) $st->topic->subject_id, 'topicId' => (string) $st->topic_id, 'subtopicId' => (string) $st->id] : null;
        };

        $recs = [];
        if ($weak = $mastery->sortBy('mastery')->first()) {
            $recs[] = ['id' => 'rec-weak', 'title' => $weak['topic'], 'subject' => $weak['subject'], 'reason' => "Mastery {$weak['mastery']}% – strengthen the fundamentals here first.", 'difficultyHint' => 'Build foundations', 'selection' => $selection((int) $weak['subtopicId'])];
        }
        $practised = $mastery->pluck('subtopicId')->flip();
        $fresh = Subtopic::query()->whereHas('topic', fn ($q) => $q->where('subject_id', $last->subject_id))->get()->first(fn ($s) => ! isset($practised[(string) $s->id]));
        if ($fresh) {
            $recs[] = ['id' => 'rec-new', 'title' => $fresh->name, 'subject' => $last->subject->name, 'reason' => "You haven't practised this subtopic yet.", 'difficultyHint' => 'Level up', 'selection' => $selection($fresh->id)];
        }
        if (($strong = $mastery->sortByDesc('mastery')->first()) && $strong['topic'] !== ($weak['topic'] ?? null)) {
            $recs[] = ['id' => 'rec-strong', 'title' => $strong['topic'], 'subject' => $strong['subject'], 'reason' => "You're at {$strong['mastery']}% – expect a harder mix next time.", 'difficultyHint' => 'Challenge', 'selection' => $selection((int) $strong['subtopicId'])];
        }

        return array_values(array_filter($recs, fn ($r) => $r['selection'] !== null));
    }
}
