<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Only two test types are offered now (topic test and practice test): reword package features and
 * descriptions that promised practice papers (Set 1–10) or full mock tests, in plans and purchased packages.
 */
return new class extends Migration
{
    /** Longest first, so a longer phrase is replaced before a shorter one inside it. */
    private const MAP = [
        'Practice papers (Set 1–10) for every subject' => 'Practice tests from any topics you pick',
        'Practice papers (Set 1–10)' => 'Practice tests from any topics you pick',
        'Full syllabus mocks with all core subjects' => 'Practice tests across all core subjects',
        'Full syllabus & term mock tests' => 'Topic tests to make every topic strong',
        'Full syllabus mock tests' => 'Topic tests for every topic',
        'Chapter & topic-wise mock tests' => 'Chapter & topic-wise tests',
        'Practice papers & concept practice' => 'Practice tests & concept practice',
        'Practice papers & term mock tests' => 'Topic tests & practice tests',
        'Practice papers & full syllabus' => 'Practice tests & full syllabus',
        'Practice papers & mock papers' => 'Topic tests & practice tests',
        'Practice papers & full mocks' => 'Topic tests & practice tests',
        'Practice papers & mocks' => 'Topic tests & practice tests',
        '+ practice papers + Adaptive papers' => '+ practice tests + adaptive tests',
        '+ practice papers' => '+ practice tests',
        'with practice papers' => 'with practice tests',
    ];

    public function up(): void
    {
        $this->swap(self::MAP);
    }

    public function down(): void
    {
        // The new wording is kept (the old test types no longer exist).
    }

    /** @param  array<string, string>  $map */
    private function swap(array $map): void
    {
        $replace = fn (?string $s) => $s === null ? null : str_replace(array_keys($map), array_values($map), $s);

        foreach (['plans', 'subscriptions'] as $table) {
            DB::table($table)->whereNotNull('features')->orderBy('id')->each(function ($row) use ($table, $replace) {
                $features = json_decode((string) $row->features, true);
                if (! is_array($features)) {
                    return;
                }
                $new = array_map(fn ($f) => is_string($f) ? $replace($f) : $f, $features);
                if ($new !== $features) {
                    DB::table($table)->where('id', $row->id)->update(['features' => json_encode($new, JSON_UNESCAPED_UNICODE)]);
                }
            });
        }

        DB::table('plans')->whereNotNull('description')->orderBy('id')->each(function ($row) use ($replace) {
            $new = $replace($row->description);
            if ($new !== $row->description) {
                DB::table('plans')->where('id', $row->id)->update(['description' => $new]);
            }
        });
    }
};
