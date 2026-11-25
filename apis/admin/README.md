# Admin API

All routes are under `/admin`, require a bearer token from a verified user, and are guarded per route by `permission:<name>` (`App\Http\Middleware\EnsurePermission`). The frontend mirrors the map in `utils/rbac.ts` only to hide UI.

Multi-school: school admins (`admin`) always see only their own school. The super admin manages schools at `/super/schools`; see [schools.md](schools.md).

## Roles → permissions (`config/permissions.php`)

| Permission | super_admin | admin (school) | content_manager |
|---|:-:|:-:|:-:|
| `schools.manage` | ✓ | | |
| `analytics.view` | ✓ | own school | ✓ |
| `students.manage` | | own school | |
| `results.view` | | own school | |
| `questions.manage` | ✓ shared + all | own school’s questions | ✓ shared |
| `questions.import` | ✓ shared | into own school | ✓ shared |
| `catalog.manage` | ✓ | read only (`GET /admin/catalog`) | ✓ |
| `tests.configure` | ✓ | | |
| `adaptive.manage` | ✓ | | |
| `skill.configure` | ✓ | | |

Students have no admin permissions (`403 forbidden`). `GET /admin/catalog` accepts `catalog.manage` or `questions.manage`, so school admins can fill the question form.

## Endpoints

| Method | Path | Permission | Doc |
|---|---|---|---|
| GET | `/admin/analytics` | analytics.view | [../performance/analytics.md](../performance/analytics.md) |
| GET | `/admin/students` | students.manage | [students.md](students.md) |
| GET | `/admin/results` | results.view | [students.md](students.md#results) |
| GET | `/admin/catalog` | catalog.manage | [catalog.md](catalog.md) |
| POST · PUT · DELETE | `/admin/catalog/{type}[/{id}]` | catalog.manage | [catalog.md](catalog.md#create--update--delete) |
| GET | `/admin/catalog/tree` | catalog.manage | [catalog.md](catalog.md#read-only-tree) |
| GET · PUT | `/admin/test-rules` | tests.configure | [catalog.md](catalog.md#test-rules) |
| GET · POST | `/admin/questions` | questions.manage | [questions.md](questions.md) |
| PUT · DELETE | `/admin/questions/{id}` | questions.manage | [questions.md](questions.md) |
| POST | `/admin/questions/import` | questions.import | [questions.md](questions.md#bulk-import) |
| GET | `/admin/adaptive/stats` | adaptive.manage | [adaptive.md](adaptive.md) |
| GET · PUT | `/admin/adaptive/config` | adaptive.manage | [adaptive.md](adaptive.md) |
| GET · PUT | `/admin/skill-config` | skill.configure | [adaptive.md](adaptive.md#skill-score-weights) |

The first admin is created by `AdminUserSeeder` from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
