<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use PDOException;
use RuntimeException;
use Tests\TestCase;

/** Unexpected errors never show their technical text (SQL, paths) to the person using the site. */
class ErrorMessagesTest extends TestCase
{
    public function test_database_and_other_errors_get_a_plain_message(): void
    {
        config(['app.debug' => true]);
        Route::get('api/v1/zz-db-down', fn () => throw new PDOException('SQLSTATE[HY000] [2002] No connection could be made (Host: 127.0.0.1, Database: skillsphere, SQL: select * from `cache`)'));
        Route::get('api/v1/zz-bug', fn () => throw new RuntimeException('Undefined index in C:\\xampp\\htdocs\\app\\Foo.php'));

        $db = $this->getJson('/api/v1/zz-db-down')->assertStatus(503)->assertJsonPath('code', 'service_unavailable');
        $this->assertStringNotContainsString('SQL', $db->getContent());
        $this->assertStringNotContainsString('127.0.0.1', $db->getContent());

        $bug = $this->getJson('/api/v1/zz-bug')->assertStatus(500)->assertJsonPath('message', 'Something went wrong. Please try again in a moment.');
        $this->assertStringNotContainsString('xampp', $bug->getContent());

        // No (or an expired) token is a 401 even when the request does not ask for JSON.
        $this->get('/api/v1/admin/review/dashboard')->assertStatus(401)->assertJsonPath('code', 'unauthenticated');

        // Messages written for people are still shown.
        $this->postJson('/api/v1/auth/signin', [])->assertStatus(422)->assertJsonPath('code', 'validation_failed');
    }
}
