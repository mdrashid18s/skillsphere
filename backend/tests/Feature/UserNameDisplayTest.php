<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class UserNameDisplayTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_name_stored_in_small_letters_is_shown_with_capitals(): void
    {
        $student = User::factory()->create(['name' => 'md  rashid saikh']);

        $this->assertSame('md  rashid saikh', DB::table('users')->where('id', $student->id)->value('name'));
        $this->assertSame('Md Rashid Saikh', $student->fresh()->name);

        $listed = collect($this->actingAs(User::factory()->superAdmin()->create())->getJson('/api/v1/admin/students')->assertOk()->json('data'))
            ->firstWhere('id', (string) $student->id);
        $this->assertSame('Md Rashid Saikh', $listed['name']);
    }

    public function test_names_in_other_scripts_are_left_as_they_are(): void
    {
        $this->assertSame('मोहम्मद राशिद', User::displayName(' मोहम्मद   राशिद '));
    }
}
