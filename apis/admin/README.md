# Admin API

All routes are under `/admin`, need a bearer token from a verified staff user, and are guarded per route by
`permission:<section>[.<action>]` (`App\Http\Middleware\EnsurePermission`). The frontend reads the signed-in
member's access from the session (`user.access`, see `utils/rbac.ts`) only to show / hide pages and buttons.

## Access: sections × actions (`config/permissions.php`)

Every admin page is a **section** (`dashboard`, `review_dashboard`, `students`, `results`, `messages`, `badges`,
`revenue`, `plans`, `subscriptions`, `coupons`, `courses`, `catalog`, `notes`, `content_health`, `tests`,
`questions`, `import`, `review`, `reports`, `test_settings`, `adaptive`, `test_logs`, `activity`). Each lists the
**actions** that make sense for it: `view`, `add`, `update`, `delete`. Any action includes `view`.

- **Super admin**: everything, plus `team` (adding members and changing access — never given to a member).
- **Member** (role `reviewer` or `content_manager`): the access the super admin chose on Team → Add member
  (`users.permissions`, `{ section: [actions] }`); when none is saved, the role's defaults from the config.
- **Student**: nothing (`403 forbidden`).

`permission:questions` takes the action from the method: GET = view, POST = add, PUT/PATCH = update,
DELETE = delete. Some routes name it, e.g. `subscriptions.update` (approve / reject / cancel / refund),
`review.update` (publish / not publish), `plans.update` (reset, batch update), `tests.update` (publish /
unpublish). A comma means "any of", e.g. `GET /admin/catalog` accepts `catalog.view, notes.view,
questions.view, review.update, import.view, tests.view, test_settings.view` (the question form needs it).
The check runs right after sign-in, before the record is looked up: no access is always 403, never 404.

`GET /auth/me` (and sign-in) returns `user.access` — the effective map.

## Team (super admin, section `team`)

| Method | Path | |
|---|---|---|
| GET | `/admin/staff` | members with `role`, `status`, `access`, `customised` (chosen, not role defaults), `written`, `reviewed` |
| GET | `/admin/staff/meta` | `{ actions, sections: [{ key, group, label, description, actions }], roles: [{ value, access }] }` for the Add / Edit page |
| GET | `/admin/staff/{id}` | one member |
| POST | `/admin/staff` | `{ name, email, mobile, role (a role key), password, access? }` → `201`. Without `access` the member follows the role's starting access |
| PUT | `/admin/staff/{id}` | `{ role?, access?, password?, status? }`. Changing role, access or password, or suspending, signs them out |

**Roles** (`staff_roles`): `reviewer` and `content_manager` are built in; the super admin adds more on the
Add member page. `users.role` holds the role's key (e.g. `accounts_manager`, made from the name). A role's
`access` is what a new member of it starts with.

| Method | Path | |
|---|---|---|
| GET | `/admin/staff/roles` | `[{ value, name, description, system, access, members }]` (also in `staff/meta` as `roles`) |
| POST | `/admin/staff/roles` | `{ name, description?, access? }` → `201`. Name: 2–40 letters / digits / spaces / `& - / ( ) .`, unique; not "Super admin" or "Student" |
| PUT | `/admin/staff/roles/{key}` | `{ name?, description?, access? }`; a built-in role keeps its name |
| DELETE | `/admin/staff/roles/{key}` | only a role the super admin added and nobody has: `409 role_built_in` / `409 role_in_use` |

Members and the session carry `roleName` ("Super admin", "Reviewer" or the added role's name).

`access` is cleaned on save: unknown sections, `team`, and actions a section does not have are dropped;
`view` is added wherever another action is given. Nothing left → `422` on `access` ("Give access to at least one section.").

## Read a student's data through the student API (read-only)

Send `X-View-As-Student: <studentId>` on `GET /auth/me`, `/attempts` (then every course, not only the current one), `/leaderboard/overall` or `/subscription` and it answers as that student. Needs the `students` section (else 403 `forbidden`); any non-GET → 403 `view_only`; a non-student id → 404. Other routes ignore the header. Used by the admin page `/super-admin/students/{id}`.

## Endpoints

| Method | Path | Permission | Doc |
|---|---|---|---|
| GET | `/admin/analytics` | dashboard | [../performance/analytics.md](../performance/analytics.md) |
| GET | `/admin/students` | students | [students.md](students.md) |
| GET | `/admin/results` | results | [students.md](students.md#results) |
| GET | `/admin/catalog` | catalog.view (and others, see above) | [catalog.md](catalog.md) |
| POST · PUT · DELETE | `/admin/catalog/{type}[/{id}]` | catalog (add / update / delete) | [catalog.md](catalog.md#create--update--delete) |
| GET | `/admin/catalog/tree` | catalog.view, courses.view, tests.view, test_settings.view | [catalog.md](catalog.md#read-only-tree) |
| GET · PUT | `/admin/test-rules` | test_settings (GET also tests.view) | [catalog.md](catalog.md#test-rules) |
| GET · POST | `/admin/questions` | questions | [questions.md](questions.md) |
| PUT · DELETE | `/admin/questions/{id}` | questions | [questions.md](questions.md) |
| POST | `/admin/questions/import` | import.add | [questions.md](questions.md#bulk-import) |
| GET | `/admin/adaptive/stats` | adaptive | [adaptive.md](adaptive.md) |
| GET · PUT | `/admin/adaptive/config` | adaptive | [adaptive.md](adaptive.md) |
| GET · PUT | `/admin/badges` | badges | Points & badges rules: `{ rules: { enabled, classLevels, examIds, freeTests, allPlans, planIds, points: [{min,max,points}], tiers: [{key,name,from,levels,step,image,color}] }, levels, options, stats }`. PUT takes `rules` (bands must cover 0–100% once each). |
| POST | `/admin/badges/reset` | badges.update | Back to the defaults in `config/badges.php`. |
| POST | `/admin/badges/recalculate` | badges.update | Award past tests that now earn points and rebuild every student's total and badge (same as `php artisan badges:recalculate`). Returns the page data + `recalculated: { students, awarded }`. |

The first admin is created by `AdminUserSeeder` from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
