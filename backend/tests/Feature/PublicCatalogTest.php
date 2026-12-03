<?php

namespace Tests\Feature;

use Database\Seeders\CatalogSeeder;
use Database\Seeders\PlanSeeder;
use Database\Seeders\SampleQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicCatalogTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CatalogSeeder::class);
        (new SampleQuestionSeeder)->run(2);
        $this->seed(PlanSeeder::class);
    }

    public function test_lists_every_class_and_exam_without_signing_in(): void
    {
        $this->getJson('/api/v1/public/catalog')->assertOk()
            ->assertJsonPath('data.freeTestLimit', 5)
            // The cheapest package (Basic) is the "from" price.
            ->assertJsonFragment(['slug' => 'neet', 'shortName' => 'NEET', 'planPrice' => 99])
            ->assertJsonFragment(['slug' => 'class-12', 'name' => 'Class 12']);
    }

    public function test_exam_page_shows_its_own_subjects_and_five_free_tests_across_subjects(): void
    {
        $data = $this->getJson('/api/v1/public/catalog/entrance/neet')->assertOk()->json('data');

        $this->assertSame('NEET', $data['owner']['shortName']);
        $this->assertSame(['Physics', 'Chemistry', 'Biology'], array_column($data['subjects'], 'name'));
        $this->assertCount(5, $data['freeTests']);
        // Free tests rotate through the subjects.
        $this->assertSame(['Physics', 'Chemistry', 'Biology', 'Physics', 'Chemistry'], array_column($data['freeTests'], 'subject'));
        $this->assertSame(99, $data['plan']['price']);
    }

    public function test_unknown_or_inactive_items_are_not_found(): void
    {
        $this->getJson('/api/v1/public/catalog/entrance/nope')->assertNotFound();
        $this->getJson('/api/v1/public/catalog/school/neet')->assertNotFound();
    }
}
