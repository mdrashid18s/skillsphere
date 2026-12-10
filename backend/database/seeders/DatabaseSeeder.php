<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // Reference data, first admin, and the starter question bank (original content, safe in any env).
        $this->call([CatalogSeeder::class, PrimaryClassesSeeder::class, AdminUserSeeder::class, QuestionBankSeeder::class, PlanSeeder::class, ExamPatternQuestionSeeder::class, PyqSeeder::class, PyqPaperSeeder::class, CentralizedTestSeeder::class]);
    }
}
