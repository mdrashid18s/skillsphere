<?php

namespace App\Services\Testing;

use App\Models\Question;
use App\Models\User;

/**
 * Shares the questions waiting for review out among the reviewers, so each one goes to one reviewer only.
 * A question goes to the reviewer with the fewest questions waiting, the lowest id first when they are
 * even, so two reviewers get half each. It stays with that reviewer (also when it comes back fixed after
 * being sent back) while they are still a reviewer; a reviewer who is removed, suspended or loses review
 * access has their waiting questions shared out again. A reviewer is an active team member who may publish
 * (review.update); the super admin is not one, and sees every waiting question.
 */
class ReviewAssigner
{
    /**
     * The reviewers' ids, lowest first.
     *
     * @return list<int>
     */
    public function reviewerIds(): array
    {
        return User::query()
            ->whereNotIn('role', [User::ROLE_STUDENT, User::ROLE_SUPER_ADMIN])
            ->where('status', 'active')
            ->orderBy('id')
            ->get(['id', 'role', 'permissions'])
            ->filter(fn (User $user) => $user->hasAccess('review', 'update'))
            ->map(fn (User $user) => (int) $user->id)
            ->values()->all();
    }

    /** Whether the user reviews only the questions given to them (a reviewer, not the super admin). */
    public function reviewsOwnShare(User $user): bool
    {
        return $user->role !== User::ROLE_SUPER_ADMIN && $user->isStaff() && $user->hasAccess('review', 'update');
    }

    /** Gives one waiting question to a reviewer; it keeps the reviewer it has while they are still one. */
    public function assign(Question $question): void
    {
        if ($question->status !== Question::STATUS_REVIEW) {
            return;
        }
        $ids = $this->reviewerIds();
        if ($question->assigned_to && in_array((int) $question->assigned_to, $ids, true)) {
            return;
        }
        $reviewer = $ids === [] ? null : $this->lightest($this->loads($ids));
        if ((int) $question->assigned_to === (int) $reviewer) {
            return;
        }
        // Not an edit of the question: its updated_at stays.
        Question::query()->whereKey($question->id)->toBase()->update(['assigned_to' => $reviewer]);
        $question->setAttribute('assigned_to', $reviewer)->syncOriginalAttribute('assigned_to');
    }

    /** Shares out, oldest first, the waiting questions with no reviewer or whose reviewer is no longer one. */
    public function assignWaiting(): void
    {
        $ids = $this->reviewerIds();
        if ($ids === []) {
            return;
        }
        $unassigned = fn ($query) => $query->where('status', Question::STATUS_REVIEW)
            ->where(fn ($q) => $q->whereNull('assigned_to')->orWhereNotIn('assigned_to', $ids));
        $waiting = $unassigned(Question::query())->orderBy('submitted_at')->orderBy('id')->pluck('id');
        if ($waiting->isEmpty()) {
            return;
        }

        $loads = $this->loads($ids);
        $given = [];
        foreach ($waiting as $questionId) {
            $reviewer = $this->lightest($loads);
            $given[$reviewer][] = $questionId;
            $loads[$reviewer]++;
        }
        foreach ($given as $reviewer => $questionIds) {
            foreach (array_chunk($questionIds, 1000) as $chunk) {
                // Only those still unassigned: another request may have shared them out meanwhile.
                $unassigned(Question::query()->whereIn('id', $chunk))->toBase()->update(['assigned_to' => $reviewer]);
            }
        }
    }

    /**
     * How many questions are waiting with each reviewer.
     *
     * @param  list<int>  $ids
     * @return array<int, int>
     */
    private function loads(array $ids): array
    {
        $counts = Question::query()
            ->where('status', Question::STATUS_REVIEW)->whereIn('assigned_to', $ids)
            ->groupBy('assigned_to')->selectRaw('assigned_to, COUNT(*) AS n')->pluck('n', 'assigned_to');

        return array_combine($ids, array_map(fn (int $id) => (int) ($counts[$id] ?? 0), $ids));
    }

    /**
     * The reviewer with the fewest waiting; the lowest id when even.
     *
     * @param  array<int, int>  $loads  reviewer id => waiting, lowest id first
     */
    private function lightest(array $loads): int
    {
        $best = array_key_first($loads);
        foreach ($loads as $id => $count) {
            if ($count < $loads[$best]) {
                $best = $id;
            }
        }

        return $best;
    }
}
