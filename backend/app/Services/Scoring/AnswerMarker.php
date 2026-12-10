<?php

namespace App\Services\Scoring;

use App\Models\QuestionType;

/**
 * Marks one answer. Labels are strings of option letters in any order ("B", "AC"); null = not answered.
 *
 *  - standard (single correct): right = full marks, wrong = − negative marks.
 *  - partial (multiple correct, JEE Advanced style): every right option and no wrong one = full marks;
 *    some right options and no wrong one = +1 per right option ticked; any wrong option = − negative marks.
 *  - all_or_nothing: exactly the right options = full marks, anything else = − negative marks.
 *  - all_or_nothing_no_negative: exactly the right options = full marks, anything else = 0.
 *
 * Not answered is always 0.
 */
class AnswerMarker
{
    public const RESULT_CORRECT = 'correct';

    public const RESULT_PARTIAL = 'partial';

    public const RESULT_INCORRECT = 'incorrect';

    public const RESULT_UNATTEMPTED = 'unattempted';

    /** "CA" → "AC"; "" / null → null. */
    public static function normalise(?string $labels): ?string
    {
        if ($labels === null) {
            return null;
        }
        // Option letters A–F (a question has 2 to 6 options).
        $letters = array_unique(str_split(strtoupper(preg_replace('/[^A-Fa-f]/', '', $labels) ?? '')));
        sort($letters);
        $out = implode('', $letters);

        return $out === '' ? null : $out;
    }

    /**
     * @return array{result: string, score: int, isCorrect: bool|null}
     */
    public function mark(?string $selected, ?string $correct, string $scheme, int $marks, int $negative): array
    {
        $selected = self::normalise($selected);
        $correct = self::normalise($correct) ?? '';
        if ($selected === null) {
            return ['result' => self::RESULT_UNATTEMPTED, 'score' => 0, 'isCorrect' => null];
        }
        if ($selected === $correct) {
            return ['result' => self::RESULT_CORRECT, 'score' => $marks, 'isCorrect' => true];
        }

        $picked = str_split($selected);
        $hasWrong = array_diff($picked, str_split($correct)) !== [];
        if ($scheme === QuestionType::SCHEME_PARTIAL && ! $hasWrong) {
            // Some of the right options and nothing wrong: one mark each, always less than full marks.
            return ['result' => self::RESULT_PARTIAL, 'score' => min(count($picked), max(0, $marks - 1)), 'isCorrect' => false];
        }

        $penalty = $scheme === QuestionType::SCHEME_ALL_OR_NOTHING_NO_NEGATIVE ? 0 : $negative;

        return ['result' => self::RESULT_INCORRECT, 'score' => -$penalty, 'isCorrect' => false];
    }
}
