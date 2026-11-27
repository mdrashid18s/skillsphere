<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Seeded PYQ questions:
 *  - drop the "[Official … Question & Answer]" line from explanations (their official source is not verified);
 *  - every seeded PYQ had its correct answer stored as option A, which shows in the practice view
 *    (canonical A–D order). Rotate the option texts so the correct one lands on different labels.
 * Questions an admin added later are untouched (only rows whose correct option is A and whose
 * explanation carries the seeded marker).
 */
return new class extends Migration
{
    public function up(): void
    {
        $questions = DB::table('questions')->where('source', 'pyq')->where('explanation', 'like', '[%Official%')->get(['id', 'explanation']);

        foreach ($questions as $q) {
            DB::transaction(function () use ($q) {
                $explanation = trim((string) preg_replace('/^\[[^\]]*Official[^\]]*\]\s*/u', '', $q->explanation));
                DB::table('questions')->where('id', $q->id)->update(['explanation' => $explanation, 'updated_at' => now()]);

                $options = DB::table('question_options')->where('question_id', $q->id)->orderBy('label')->get(['id', 'label', 'text', 'is_correct']);
                if ($options->count() !== 4 || ! $options->first()->is_correct) {
                    return;
                }
                $shift = $q->id % 4;
                if ($shift === 0) {
                    return;
                }
                // Option at position p takes the text that was at (p + shift) mod 4.
                foreach ($options->values() as $pos => $opt) {
                    $from = $options[($pos + $shift) % 4];
                    DB::table('question_options')->where('id', $opt->id)->update(['text' => $from->text, 'is_correct' => $from->is_correct]);
                }
            });
        }
    }

    /** Data clean-up only: nothing to undo. */
    public function down(): void {}
};
