<?php

namespace Database\Seeders;

use App\Models\EntranceExam;
use App\Models\Plan;
use App\Models\SchoolClass;
use Illuminate\Database\Seeder;

/**
 * One test package per entrance exam and per class: a number of tests plus notes (no yearly expiry).
 * Idempotent: an exam or class that already has a plan is left alone (admin may have edited it).
 */
class PlanSeeder extends Seeder
{
    private const EXAM_PRICES = ['neet' => 1499, 'jee-main' => 1499, 'jee-adv' => 1999, 'cuet' => 999, 'bitsat' => 999];

    public const FEATURES = ['Chapter-wise notes', 'Detailed solutions & result analysis', 'Skill score & topic mastery'];

    /** Default number of tests for a price (₹299 → 30 … ₹1,999 → 150). */
    public static function testsFor(int $price): int
    {
        return match (true) {
            $price <= 299 => 30,
            $price <= 499 => 50,
            $price <= 699 => 75,
            $price <= 999 => 100,
            $price <= 1499 => 120,
            default => 150,
        };
    }

    public function run(): void
    {
        $order = 1;
        foreach (EntranceExam::query()->orderBy('id')->get() as $exam) {
            Plan::query()->firstOrCreate(['entrance_exam_id' => $exam->id], [
                'category' => Plan::ENTRANCE,
                'name' => $exam->short_name,
                'description' => "{$exam->short_name} test package with notes",
                'price' => $price = self::EXAM_PRICES[$exam->slug] ?? 999,
                'test_count' => self::testsFor($price),
                'features' => self::FEATURES,
                'duration_days' => null,
                'sort_order' => $order++,
            ]);
        }

        foreach (SchoolClass::query()->orderBy('level')->get() as $class) {
            Plan::query()->firstOrCreate(['class_id' => $class->id], [
                'category' => Plan::CLASS_WISE,
                'name' => $class->name,
                'description' => "{$class->name} test package with notes, all subjects",
                'price' => $price = $class->level <= 5 ? 299 : ($class->level <= 8 ? 499 : ($class->level <= 10 ? 699 : 999)),
                'test_count' => self::testsFor($price),
                'features' => self::FEATURES,
                'duration_days' => null,
                'sort_order' => 100 + $class->level,
            ]);
        }
    }
}
