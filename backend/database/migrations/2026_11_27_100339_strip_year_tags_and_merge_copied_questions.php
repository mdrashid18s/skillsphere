<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The former previous-year questions began with a year tag ("[NEET 2024] …") and were the same few
 * questions copied under different years. The tag is removed and only one copy of each question
 * stays (other copies are soft-deleted when a past test used them, removed otherwise).
 */
return new class extends Migration
{
    private const TAG = '/^\[[^\]]*\b(19|20)\d{2}\]\s*/u';

    public function up(): void
    {
        $now = now();
        $tagged = DB::table('questions')->whereNull('deleted_at')->where('text', 'like', '[%')->orderBy('id')
            ->get(['id', 'subject_id', 'subtopic_id', 'text'])
            ->filter(fn ($q) => preg_match(self::TAG, $q->text));

        $groups = $tagged->groupBy(fn ($q) => $q->subject_id.'|'.$q->subtopic_id.'|'.mb_strtolower(trim((string) preg_replace(self::TAG, '', $q->text))));

        foreach ($groups as $copies) {
            $keep = $copies->first();
            DB::table('questions')->where('id', $keep->id)->update(['text' => trim((string) preg_replace(self::TAG, '', $keep->text)), 'updated_at' => $now]);

            $extra = $copies->pluck('id')->reject(fn ($id) => $id === $keep->id)->values();
            if ($extra->isEmpty()) {
                continue;
            }
            $used = DB::table('student_answers')->whereIn('question_id', $extra)->distinct()->pluck('question_id');
            DB::table('questions')->whereIn('id', $used)->update(['status' => 'retired', 'deleted_at' => $now]);
            DB::table('questions')->whereIn('id', $extra->diff($used))->delete();
        }
    }

    public function down(): void
    {
        // Merged copies are not restored.
    }
};
