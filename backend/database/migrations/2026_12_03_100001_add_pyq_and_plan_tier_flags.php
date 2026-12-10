<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Restore Previous Year Questions (PYQ) support and gate PYQ access by plan tier:
 *  - Basic tier: NO PYQ (includes_pyq = false)
 *  - Intermediate & Advance tiers: PYQ included (includes_pyq = true)
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('questions', 'year')) {
            Schema::table('questions', function (Blueprint $table) {
                $table->unsignedSmallInteger('year')->nullable()->after('source');
                $table->index(['source', 'year']);
            });
        }

        if (! Schema::hasColumn('tests', 'pyq_year')) {
            Schema::table('tests', function (Blueprint $table) {
                $table->unsignedSmallInteger('pyq_year')->nullable()->after('mode');
            });
        }

        if (! Schema::hasColumn('plans', 'includes_pyq')) {
            Schema::table('plans', function (Blueprint $table) {
                $table->boolean('includes_pyq')->default(true)->after('duration_days');
            });
        }

        if (! Schema::hasColumn('subscriptions', 'includes_pyq')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->boolean('includes_pyq')->default(true)->after('duration_days');
            });
        }

        $tiers = config('course_settings.course_tiers', []);
        foreach (DB::table('plans')->get(['id', 'name', 'features']) as $plan) {
            $lower = strtolower((string) $plan->name);
            if (str_ends_with($lower, ' basic')) {
                $features = collect((array) json_decode((string) $plan->features, true))
                    ->reject(fn ($f) => is_string($f) && preg_match('/pyq|previous year/i', $f))
                    ->values()
                    ->all();
                DB::table('plans')->where('id', $plan->id)->update([
                    'includes_pyq' => false,
                    'features' => json_encode($features),
                ]);
            } elseif (str_ends_with($lower, ' intermediate')) {
                $def = $tiers['intermediate']['features'] ?? null;
                $features = is_array($def) ? $def : collect((array) json_decode((string) $plan->features, true))
                    ->prepend('Previous Year Questions (PYQ) included')
                    ->unique()->values()->all();
                DB::table('plans')->where('id', $plan->id)->update([
                    'includes_pyq' => true,
                    'features' => json_encode($features),
                ]);
            } elseif (str_ends_with($lower, ' advance')) {
                $def = $tiers['advance']['features'] ?? null;
                $features = is_array($def) ? $def : collect((array) json_decode((string) $plan->features, true))
                    ->prepend('Full Previous Year Questions (PYQ) bank & year-wise tests')
                    ->unique()->values()->all();
                DB::table('plans')->where('id', $plan->id)->update([
                    'includes_pyq' => true,
                    'features' => json_encode($features),
                ]);
            }
        }

        foreach (DB::table('subscriptions')->get(['id', 'plan_name']) as $sub) {
            $isBasic = str_ends_with(strtolower((string) $sub->plan_name), ' basic');
            DB::table('subscriptions')->where('id', $sub->id)->update([
                'includes_pyq' => ! $isBasic,
            ]);
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('subscriptions', 'includes_pyq')) {
            Schema::table('subscriptions', function (Blueprint $table) {
                $table->dropColumn('includes_pyq');
            });
        }
        if (Schema::hasColumn('plans', 'includes_pyq')) {
            Schema::table('plans', function (Blueprint $table) {
                $table->dropColumn('includes_pyq');
            });
        }
        if (Schema::hasColumn('tests', 'pyq_year')) {
            Schema::table('tests', function (Blueprint $table) {
                $table->dropColumn('pyq_year');
            });
        }
        if (Schema::hasColumn('questions', 'year')) {
            Schema::table('questions', function (Blueprint $table) {
                $table->dropIndex(['source', 'year']);
                $table->dropColumn('year');
            });
        }
    }
};
