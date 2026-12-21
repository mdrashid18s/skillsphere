<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\IdCipher;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Record ids leave the API only as AES tokens and come back in as tokens (see IdCipher, EncryptIds). */
class IdEncryptionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.encrypt_ids' => true]);
        IdCipher::flush();
    }

    public function test_a_token_decrypts_back_to_its_id_and_a_changed_token_does_not(): void
    {
        $token = IdCipher::encode(28);

        $this->assertMatchesRegularExpression('/^[A-Za-z0-9_-]{22}$/', $token);
        $this->assertSame($token, IdCipher::encode(28));
        $this->assertNotSame($token, IdCipher::encode(29));
        $this->assertSame(28, IdCipher::decode($token));

        $changed = ($token[0] === 'A' ? 'B' : 'A').substr($token, 1);
        $this->assertNull(IdCipher::decode($changed));
        $this->assertNull(IdCipher::decode('28'));
        $this->assertNull(IdCipher::decode('pay_Q1w2e3r4t5y6u7i8o9'));

        $this->artisan('id:decode', ['token' => [$token]])->expectsOutput("{$token} → 28")->assertSuccessful();
        $this->artisan('id:encode', ['id' => ['28']])->expectsOutput("28 → {$token}")->assertSuccessful();
    }

    public function test_a_different_key_gives_different_tokens(): void
    {
        $token = IdCipher::encode(28);

        config(['app.id_cipher_key' => 'another-secret']);
        IdCipher::flush();

        $this->assertNotSame($token, IdCipher::encode(28));
        $this->assertNull(IdCipher::decode($token));
    }

    public function test_ids_in_replies_are_tokens_with_the_student_number_beside_them(): void
    {
        $student = User::factory()->create(['name' => 'Asha Verma']);
        $admin = User::factory()->superAdmin()->create();

        $row = collect($this->actingAs($admin)->getJson('/api/v1/admin/students')->assertOk()->json('data'))
            ->firstWhere('name', 'Asha Verma');

        $this->assertSame(IdCipher::encode($student->id), $row['id']);
        $this->assertSame(IdCipher::studentCode($student->id), $row['code']);
        $this->assertStringNotContainsString('"id":'.$student->id, $this->getJson('/api/v1/admin/students')->getContent());
    }

    public function test_a_token_in_the_url_opens_the_record_but_a_plain_or_changed_id_does_not(): void
    {
        $student = User::factory()->create();
        $student->profile()->updateOrCreate([], ['parent_name' => 'Sunita Sharma', 'parent_mobile' => '9876543210']);
        $admin = User::factory()->superAdmin()->create();
        $token = IdCipher::encode($student->id);

        $this->actingAs($admin)->getJson("/api/v1/admin/students/{$token}/parent-report")->assertOk()
            ->assertJsonPath('data.parent.name', 'Sunita Sharma')
            ->assertJsonPath('data.children.0.id', $token);

        $this->getJson("/api/v1/admin/students/{$student->id}/parent-report")->assertNotFound();
        $this->getJson('/api/v1/admin/students/'.($token[0] === 'A' ? 'B' : 'A').substr($token, 1).'/parent-report')->assertNotFound();
        $this->getJson('/api/v1/admin/results/students/'.IdCipher::encode($student->id))->assertOk();
        $this->getJson("/api/v1/admin/results/students/{$student->id}")->assertNotFound();
    }

    public function test_the_view_as_student_header_takes_a_token_not_a_plain_id(): void
    {
        $student = User::factory()->create(['email' => 'kid@example.com']);
        $admin = User::factory()->superAdmin()->create();

        $this->actingAs($admin)->getJson('/api/v1/auth/me', ['X-View-As-Student' => IdCipher::encode($student->id)])
            ->assertOk()->assertJsonPath('data.user.email', 'kid@example.com');
        $this->getJson('/api/v1/auth/me', ['X-View-As-Student' => (string) $student->id])->assertNotFound();
    }

    public function test_tokens_sent_in_the_body_and_as_map_keys_are_read_as_ids(): void
    {
        $student = User::factory()->create(['email_verified_at' => now()]);
        $subject = IdCipher::encode(10);

        $this->actingAs($student)->patchJson('/api/v1/profile', ['subjectLevels' => [$subject => 'weak']])->assertOk()
            ->assertJsonPath("data.profile.subjectLevels.{$subject}", 'weak');

        // Stored by the plain id, which is what the adaptive engine reads.
        $this->assertSame(['10' => 'weak'], $student->profile()->first()->subject_levels);
    }
}
