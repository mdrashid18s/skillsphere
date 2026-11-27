<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The previous-year questions (PYQ) section is removed:
 *  - PYQ questions were copies of a few questions labelled with different years. One copy of each
 *    stays as a normal practice question; the other copies go (soft-deleted when a past test used
 *    them, so old results still show them).
 *  - Past PYQ tests are kept as full mock tests; tests.pyq_year and questions.year are dropped.
 *  - PYQ settings and the "10 Years PYQs" line in package features are removed.
 */
return new class extends Migration
{
    public function up(): void
    {
        $now = now();

        // 1. Keep one copy of each PYQ question (same subject, subtopic and text) as a practice question.
        $groups = DB::table('questions')->where('source', 'pyq')->whereNull('deleted_at')
            ->orderBy('id')->get(['id', 'subject_id', 'subtopic_id', 'text'])
            ->groupBy(fn ($q) => $q->subject_id.'|'.$q->subtopic_id.'|'.mb_strtolower(trim($q->text)));

        foreach ($groups as $copies) {
            $keep = $copies->first()->id;
            DB::table('questions')->where('id', $keep)->update(['source' => 'practice', 'updated_at' => $now]);

            $extra = $copies->pluck('id')->reject(fn ($id) => $id === $keep)->values();
            if ($extra->isEmpty()) {
                continue;
            }
            $used = DB::table('student_answers')->whereIn('question_id', $extra)->distinct()->pluck('question_id');
            DB::table('questions')->whereIn('id', $used)->update(['source' => 'practice', 'status' => 'retired', 'deleted_at' => $now]);
            DB::table('questions')->whereIn('id', $extra->diff($used))->delete();
        }
        DB::table('questions')->where('source', 'pyq')->update(['source' => 'practice']);

        // 2. Past PYQ tests stay in students' history as full mock tests.
        foreach (DB::table('tests')->where('mode', 'pyq')->get(['id', 'title']) as $test) {
            DB::table('tests')->where('id', $test->id)->update([
                'mode' => 'mock',
                'title' => preg_replace('/Previous year questions( \d{4})?$/', 'Full mock test', $test->title),
            ]);
        }

        Schema::table('tests', function (Blueprint $table) {
            $table->dropColumn('pyq_year');
        });
        Schema::table('questions', function (Blueprint $table) {
            $table->dropIndex(['source', 'year']);
        });
        Schema::table('questions', function (Blueprint $table) {
            $table->dropColumn('year');
            $table->index('source');
        });

        // 3. PYQ settings and package features.
        $modes = DB::table('platform_settings')->where('key', 'test_modes')->value('value');
        if ($modes) {
            $value = array_diff_key((array) json_decode($modes, true), array_flip(['pyq_min_questions', 'pyq_from_year', 'pyq_to_year']));
            DB::table('platform_settings')->where('key', 'test_modes')->update(['value' => json_encode($value)]);
        }
        foreach (DB::table('plans')->get(['id', 'features']) as $plan) {
            $features = (array) json_decode((string) $plan->features, true);
            $clean = array_map(fn (string $f) => preg_match('/PYQ|previous year/i', $f) ? 'Practice papers (Set 1–10) for every subject' : $f, $features);
            if ($clean !== $features) {
                DB::table('plans')->where('id', $plan->id)->update(['features' => json_encode(array_values(array_unique($clean)))]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('tests', function (Blueprint $table) {
            $table->unsignedSmallInteger('pyq_year')->nullable()->after('mode');
        });
        Schema::table('questions', function (Blueprint $table) {
            $table->dropIndex(['source']);
            $table->unsignedSmallInteger('year')->nullable()->after('source');
            $table->index(['source', 'year']);
        });
        // Removed duplicate questions are not restored.
    }
};
