<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The skill score is no longer shown to students (the overall percentage is): rename the package
 * feature "Skill score & topic mastery…" in existing plans and purchased packages.
 */
return new class extends Migration
{
    private const FROM = 'Skill score & topic mastery';

    private const TO = 'Overall percentage & topic mastery';

    public function up(): void
    {
        $this->swap(self::FROM, self::TO);
    }

    public function down(): void
    {
        $this->swap(self::TO, self::FROM);
    }

    private function swap(string $from, string $to): void
    {
        foreach (['plans', 'subscriptions'] as $table) {
            DB::table($table)->whereNotNull('features')->where('features', 'like', '%'.$from.'%')->orderBy('id')->each(function ($row) use ($table, $from, $to) {
                $features = json_decode((string) $row->features, true);
                if (! is_array($features)) {
                    return;
                }
                $features = array_map(fn ($f) => is_string($f) ? str_replace($from, $to, $f) : $f, $features);
                DB::table($table)->where('id', $row->id)->update(['features' => json_encode($features, JSON_UNESCAPED_UNICODE)]);
            });
        }
    }
};
