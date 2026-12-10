<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\StaffRole;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Team roles (super admin): the built-in Reviewer and Content manager plus any role the super admin
 * adds on Team → Add member. A role is a name and the access a new member of it starts with.
 */
class StaffRoleController extends Controller
{
    /** Letters (any language), digits, spaces and & - / ( ) . — e.g. "Accounts & Payments". */
    private const NAME = '/^[\pL\pN][\pL\pN &\-\/().]*$/u';

    /** GET /admin/staff/roles */
    public function index(): JsonResponse
    {
        return $this->ok(self::all());
    }

    /** POST /admin/staff/roles { name, description?, access? } → 201 */
    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $role = StaffRole::query()->create([
            'key' => StaffRole::keyFor($data['name']),
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'access' => User::cleanAccess($data['access'] ?? []),
        ]);

        return $this->ok(self::present($role), 201);
    }

    /** PUT /admin/staff/roles/{role} { name?, description?, access? } — the starting access of the built-in roles can change too; their names can't. */
    public function update(Request $request, StaffRole $role): JsonResponse
    {
        $data = $this->validated($request, $role);
        if ($role->is_system && isset($data['name']) && $data['name'] !== $role->name) {
            throw ValidationException::withMessages(['name' => 'A built-in role keeps its name.']);
        }
        if (array_key_exists('access', $data)) {
            $data['access'] = User::cleanAccess($data['access'] ?? []);
        }
        $role->fill($data)->save();

        return $this->ok(self::present($role->fresh()));
    }

    /** DELETE /admin/staff/roles/{role} — only a role the super admin added, and only while nobody has it. */
    public function destroy(StaffRole $role): JsonResponse
    {
        if ($role->is_system) {
            throw new ApiException(409, 'A built-in role can’t be deleted.', 'role_built_in');
        }
        $members = $role->members()->count();
        if ($members > 0) {
            throw new ApiException(409, "{$members} ".($members === 1 ? 'member has' : 'members have').' this role. Give them another role first.', 'role_in_use');
        }
        $role->delete();

        return $this->ok(['deleted' => true]);
    }

    /** @return list<array<string, mixed>> Built-in roles first, then the others by name. */
    public static function all(): array
    {
        $counts = User::query()->selectRaw('role, count(*) as n')->where('role', '!=', User::ROLE_STUDENT)->groupBy('role')->pluck('n', 'role');

        return StaffRole::query()->orderByDesc('is_system')->orderBy('id')->get()
            ->map(fn (StaffRole $r) => self::present($r, (int) ($counts[$r->key] ?? 0)))
            ->all();
    }

    /** @return array<string, mixed> */
    private static function present(StaffRole $r, ?int $members = null): array
    {
        return [
            'value' => $r->key,
            'name' => $r->name,
            'description' => $r->description,
            'system' => (bool) $r->is_system,
            'access' => (object) User::cleanAccess($r->access ?? []),
            'members' => $members ?? $r->members()->count(),
        ];
    }

    /** @return array{name?: string, description?: ?string, access?: array<mixed>} */
    private function validated(Request $request, ?StaffRole $role = null): array
    {
        $request->merge(array_filter([
            'name' => is_string($request->input('name')) ? trim((string) preg_replace('/\s+/u', ' ', $request->input('name'))) : null,
            'description' => is_string($request->input('description')) ? trim($request->input('description')) : null,
        ], fn ($v) => $v !== null));
        $data = $request->validate([
            'name' => [$role ? 'sometimes' : 'required', 'string', 'min:2', 'max:40', 'regex:'.self::NAME, Rule::unique('staff_roles', 'name')->ignore($role?->id)],
            'description' => ['sometimes', 'nullable', 'string', 'max:200'],
            'access' => ['sometimes', 'array'],
            'access.*' => ['array'],
            'access.*.*' => ['string', Rule::in(config('permissions.actions'))],
        ], [
            'name.required' => 'Type a name for the role.',
            'name.min' => 'The role name needs at least 2 characters.',
            'name.regex' => 'Use letters, numbers and spaces (also & - / ( ) .).',
            'name.unique' => 'A role with this name already exists.',
        ]);
        if (isset($data['name']) && in_array(mb_strtolower($data['name']), ['super admin', 'super_admin', 'student'], true)) {
            throw ValidationException::withMessages(['name' => 'This name is kept for the super admin and students.']);
        }

        return $data;
    }
}
