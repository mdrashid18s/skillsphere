<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StaffRequest;
use App\Models\Question;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/**
 * The team (super admin only): reviewers and content managers, each with their own access — which
 * admin sections they may open and what they may do there (view / add / update / delete). Members sign
 * in on the normal sign-in page with the email and password set here; suspending one, or changing their
 * role, access or password, signs them out everywhere.
 */
class StaffController extends Controller
{
    /** GET /admin/staff */
    public function index(): JsonResponse
    {
        $reviewed = Question::query()->whereNotNull('reviewed_by')->selectRaw('reviewed_by, count(*) as n')->groupBy('reviewed_by')->pluck('n', 'reviewed_by');
        $written = Question::query()->whereNotNull('created_by')->selectRaw('created_by, count(*) as n')->groupBy('created_by')->pluck('n', 'created_by');

        return $this->ok(User::query()
            ->where('role', '!=', User::ROLE_STUDENT)
            ->orderByRaw('role = ? desc', [User::ROLE_SUPER_ADMIN])
            ->orderBy('name')
            ->get()
            ->map(fn (User $u) => $this->present($u, (int) ($reviewed[$u->id] ?? 0), (int) ($written[$u->id] ?? 0)))
            ->all());
    }

    /**
     * GET /admin/staff/meta — what the Add / Edit member page offers: the sections (sidebar order) with
     * the actions each allows, and every role (built in or added) with its starting access.
     */
    public function meta(): JsonResponse
    {
        $sections = [];
        foreach (config('permissions.sections') as $key => $s) {
            $sections[] = ['key' => $key, 'group' => $s['group'], 'label' => $s['label'], 'description' => $s['description'], 'actions' => $s['actions']];
        }

        return $this->ok([
            'actions' => config('permissions.actions'),
            'sections' => $sections,
            'roles' => StaffRoleController::all(),
        ]);
    }

    /** GET /admin/staff/{user} */
    public function show(User $user): JsonResponse
    {
        $this->ensureMember($user, allowSuperAdmin: true);

        return $this->ok($this->present($user));
    }

    /** POST /admin/staff { name, email, mobile, role (a team role's key), password, access: { section: [actions] } } */
    public function store(StaffRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = DB::transaction(function () use ($data) {
            $user = User::query()->create(collect($data)->except('access')->all() + ['status' => 'active']);
            // Without an access map the member follows their role's defaults.
            $user->forceFill(['email_verified_at' => now(), 'permissions' => isset($data['access']) ? $this->cleanAccessOrFail($data['access']) : null])->save();

            return $user;
        });

        return $this->ok($this->present($user), 201);
    }

    /** PUT /admin/staff/{user} { role?, access?, password?, status?: active|suspended } */
    public function update(Request $request, User $user): JsonResponse
    {
        $this->ensureMember($user);
        $data = $request->validate([
            'role' => ['sometimes', 'string', Rule::exists('staff_roles', 'key')],
            'access' => ['sometimes', 'array'],
            'access.*' => ['array'],
            'access.*.*' => ['string', Rule::in(config('permissions.actions'))],
            'password' => ['sometimes', 'string', 'max:72', Password::min(8)->letters()->numbers()],
            'status' => ['sometimes', 'in:active,suspended'],
        ], ['role.exists' => 'Choose one of the roles.']);

        $user->fill(collect($data)->only(['role', 'password', 'status'])->all());
        if (array_key_exists('access', $data)) {
            $user->forceFill(['permissions' => $this->cleanAccessOrFail($data['access'])]);
        }
        $accessChanged = $user->isDirty(['role', 'permissions']);
        $user->save();
        if (($data['status'] ?? null) === 'suspended' || isset($data['password']) || $accessChanged) {
            // They sign in again with the new password / access; a suspended member is signed out.
            $user->tokens()->delete();
        }

        return $this->ok($this->present($user->fresh()));
    }

    /**
     * @param  array<mixed>  $access
     * @return array<string, list<string>>
     */
    private function cleanAccessOrFail(array $access): array
    {
        $clean = User::cleanAccess($access);
        if ($clean === []) {
            throw ValidationException::withMessages(['access' => 'Give access to at least one section.']);
        }

        return $clean;
    }

    private function ensureMember(User $user, bool $allowSuperAdmin = false): void
    {
        $isMember = $user->isStaff() && $user->role !== User::ROLE_SUPER_ADMIN;
        if (! $isMember && ! ($allowSuperAdmin && $user->role === User::ROLE_SUPER_ADMIN)) {
            throw new ApiException(403, 'Only team members can be changed here.', 'forbidden');
        }
    }

    /** @return array<string, mixed> */
    private function present(User $u, int $reviewed = 0, int $written = 0): array
    {
        return [
            'id' => (string) $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'mobile' => $u->mobile,
            'role' => $u->role,
            'roleName' => $u->roleName(),
            'status' => $u->status,
            // What they may do: { section: [actions] }; customised = chosen by the super admin (not the role's defaults).
            'access' => (object) $u->accessMap(),
            'customised' => $u->role !== User::ROLE_SUPER_ADMIN && $u->permissions !== null,
            'reviewed' => $reviewed,
            'written' => $written,
            'createdAt' => $u->created_at?->toIso8601String(),
        ];
    }
}
