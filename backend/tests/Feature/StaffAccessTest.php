<?php

namespace Tests\Feature;

use App\Models\ContactMessage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Team → Add member: the super admin picks a role, then the sections and the actions in each. */
class StaffAccessTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::factory()->superAdmin()->create();
    }

    /** @param  array<string, list<string>>  $access */
    private function addMember(array $access, string $role = 'content_manager'): User
    {
        $id = $this->actingAs($this->admin)->postJson('/api/v1/admin/staff', [
            'name' => 'Kavya Sharma', 'email' => 'kavya@example.com', 'mobile' => '9876543210', 'role' => $role, 'password' => 'Team@1234', 'access' => $access,
        ])->assertCreated()->json('data.id');

        return User::query()->findOrFail($id);
    }

    public function test_a_member_can_do_only_the_actions_given_in_each_section(): void
    {
        // Coupons: view + add only. "team" can never be given; an action a section does not have is dropped.
        $member = $this->addMember(['coupons' => ['add'], 'messages' => ['update'], 'team' => ['view'], 'results' => ['delete']]);
        $this->assertSame(['messages' => ['view', 'update'], 'coupons' => ['view', 'add']], $member->permissions);
        $message = ContactMessage::factory()->create();

        $this->actingAs($member);
        $this->getJson('/api/v1/admin/coupons')->assertOk();
        $this->postJson('/api/v1/admin/coupons', [])->assertStatus(422); // allowed: fails only on the empty form
        $this->putJson('/api/v1/admin/coupons/999999/status', ['isActive' => false])->assertForbidden(); // 403 before looking it up
        $this->getJson('/api/v1/admin/plans/meta')->assertForbidden();
        $this->getJson('/api/v1/admin/questions')->assertForbidden();
        $this->getJson('/api/v1/admin/staff')->assertForbidden();
        $this->putJson("/api/v1/admin/contact-messages/{$message->id}", ['status' => 'replied'])->assertOk();
        $this->deleteJson("/api/v1/admin/contact-messages/{$message->id}")->assertForbidden();
        $this->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.user.access', ['messages' => ['view', 'update'], 'coupons' => ['view', 'add']]);
    }

    public function test_without_a_saved_choice_the_role_defaults_apply(): void
    {
        $reviewer = User::factory()->reviewer()->create();
        $this->actingAs($reviewer)->getJson('/api/v1/admin/review/dashboard')->assertOk();
        $this->getJson('/api/v1/admin/questions')->assertForbidden();

        $meta = $this->actingAs($this->admin)->getJson('/api/v1/admin/staff/meta')->assertOk()->json('data');
        $this->assertContains('coupons', array_column($meta['sections'], 'key'));
        $this->assertNotContains('team', array_column($meta['sections'], 'key'));
        $this->assertSame(['view', 'update', 'delete'], collect($meta['roles'])->firstWhere('value', 'reviewer')['access']['review']);
    }

    public function test_the_super_admin_adds_roles_and_gives_them_to_members(): void
    {
        $this->actingAs($this->admin);
        $this->postJson('/api/v1/admin/staff/roles', ['name' => 'Super Admin'])->assertStatus(422)->assertJsonValidationErrors('name');
        $this->postJson('/api/v1/admin/staff/roles', ['name' => 'Reviewer'])->assertStatus(422)->assertJsonValidationErrors('name');

        $role = $this->postJson('/api/v1/admin/staff/roles', ['name' => '  Accounts   Manager ', 'access' => ['coupons' => ['delete'], 'team' => ['view']]])
            ->assertCreated()->assertJsonPath('data.value', 'accounts_manager')->assertJsonPath('data.name', 'Accounts Manager')
            ->assertJsonPath('data.access', ['coupons' => ['view', 'delete']])->json('data');
        $this->assertContains('accounts_manager', array_column($this->getJson('/api/v1/admin/staff/meta')->json('data.roles'), 'value'));

        // Without an access map the member gets the role's starting access.
        $member = User::query()->findOrFail($this->postJson('/api/v1/admin/staff', [
            'name' => 'Meena Gupta', 'email' => 'meena@example.com', 'mobile' => '9876543212', 'role' => $role['value'], 'password' => 'Team@1234',
        ])->assertCreated()->assertJsonPath('data.roleName', 'Accounts Manager')->json('data.id'));

        $this->actingAs($member)->getJson('/api/v1/admin/coupons')->assertOk();
        $this->getJson('/api/v1/admin/questions')->assertForbidden();
        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.user.roleName', 'Accounts Manager');

        $this->actingAs($this->admin)->putJson('/api/v1/admin/staff/roles/accounts_manager', ['name' => 'Accounts Team', 'access' => ['revenue' => ['view']]])
            ->assertOk()->assertJsonPath('data.name', 'Accounts Team')->assertJsonPath('data.members', 1);
        $this->deleteJson('/api/v1/admin/staff/roles/accounts_manager')->assertStatus(409)->assertJsonPath('code', 'role_in_use');
        $this->deleteJson('/api/v1/admin/staff/roles/reviewer')->assertStatus(409)->assertJsonPath('code', 'role_built_in');

        $this->putJson("/api/v1/admin/staff/{$member->id}", ['role' => 'reviewer'])->assertOk();
        $this->deleteJson('/api/v1/admin/staff/roles/accounts_manager')->assertOk();
        $this->putJson("/api/v1/admin/staff/{$member->id}", ['role' => 'accounts_manager'])->assertStatus(422)->assertJsonValidationErrors('role');
        $this->actingAs($member)->postJson('/api/v1/admin/staff/roles', ['name' => 'Sneaky'])->assertForbidden();
    }

    public function test_changing_a_members_access_applies_at_once_and_signs_them_out(): void
    {
        $member = $this->addMember(['students' => ['view']]);
        $member->createToken('web');

        $this->actingAs($this->admin)->postJson('/api/v1/admin/staff', [
            'name' => 'Ravi Kumar', 'email' => 'ravi@example.com', 'mobile' => '9876543211', 'role' => 'reviewer', 'password' => 'Team@1234', 'access' => ['team' => ['view']],
        ])->assertStatus(422)->assertJsonValidationErrors('access');

        $this->putJson("/api/v1/admin/staff/{$member->id}", ['role' => 'reviewer', 'access' => ['review' => ['update']]])
            ->assertOk()->assertJsonPath('data.access.review', ['view', 'update'])->assertJsonPath('data.customised', true);
        $this->assertSame(0, $member->tokens()->count());

        $member->refresh();
        $this->actingAs($member)->getJson('/api/v1/admin/students')->assertForbidden();
        $this->getJson('/api/v1/admin/review/questions')->assertOk();
        $this->deleteJson('/api/v1/admin/review/questions/999999')->assertForbidden();
    }
}
