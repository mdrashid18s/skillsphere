# Schools (multi-school)

One installation serves many schools. Each school gets its own URL code:

| URL | Who | What |
|---|---|---|
| `/` | everyone | Platform landing; "Sign in" asks for a school code (`/join`) |
| `/{code}` e.g. `/ero` | the school's students | School landing, sign up, sign in, dashboard, tests, results |
| `/{code}/admin` | the school admin | Own students, results, analytics and school-only questions |
| `/super-admin` | super admin | Schools, shared catalog and question bank, test rules, engine settings |

## Data ownership

| Data | Owner |
|---|---|
| Catalog (classes, boards, exams, subjects, topics, subtopics) | Shared; managed by the super admin |
| Shared question bank (`questions.school_id = NULL`) | Super admin and content team |
| School-only questions (`questions.school_id = <school>`) | That school's admin. Used only in that school's students' tests, on top of the shared bank. |
| Students, attempts, results | The school the student signed up at (`users.school_id`). Visible **only to that school's admin**. The super admin sees counts on the Schools page but cannot list students or results (`403`). |
| Test rules, skill weights, adaptive engine | Platform-wide (super admin) |

## How a request is scoped

The frontend sends the school code from its URL on every request:

```
X-School: ero
```

`ResolveSchool` middleware looks it up:

| Situation | Response |
|---|---|
| Code unknown | `404 school_not_found` |
| School inactive | `403 school_inactive` |
| No header | Platform request (super admin) |

After authentication, `EnsureSchoolMember` checks that a school user is using their own school's code; otherwise `403 wrong_school`. This means a token issued at `/ero` can't be used at `/abc`.

| Action | Rule |
|---|---|
| Sign up | Requires a school; the student joins that school (`422 school_required` without one) |
| Sign in | School users only at their school (`403 wrong_school`). Platform users only without a school (`403 use_platform_login`). |
| Students and results lists | School admins only, always limited to their own school |
| Analytics and questions lists | School admins get their own school. Platform users get everything, or one school with `?school=<code>` (analytics). |

Emails are unique across the whole platform, so a person can't have accounts at two schools with the same email.

## Public branding

`GET /schools/{code}` (no auth) returns:

```json
{ "data": { "code": "ero", "name": "ERO School", "city": "Pune", "logoUrl": null, "isActive": true } }
```

## Super admin endpoints (`permission:schools.manage`)

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/super/schools` | | `SchoolRecord[]` |
| POST | `/super/schools` | `{ "code": "ero", "name": "ERO School", "city": "Pune", "contactEmail": "office@ero.edu", "admin": { "name": "…", "email": "…", "password": "…" } }` (`admin` optional) | `201` + list |
| PUT | `/super/schools/{id}` | any of `code`, `name`, `city`, `contactEmail`, `isActive` | list |
| DELETE | `/super/schools/{id}` | | list, or `409 in_use` if it has users or questions; deactivate it instead |
| POST | `/super/schools/{id}/admins` | `{ "name", "email", "password", "mobile"? }` | `201` + list |
| PUT | `/super/schools/{id}/admins/{userId}/password` | `{ "password" }` | list; the admin is signed out everywhere |
| DELETE | `/super/schools/{id}/admins/{userId}` | | list |

`SchoolRecord`:

```json
{
  "id": "1", "code": "ero", "name": "ERO School", "city": "Pune", "contactEmail": null, "isActive": true,
  "createdAt": "…", "stats": { "students": 120, "questions": 35, "testsTaken": 980 },
  "admins": [{ "id": "12", "name": "Principal", "email": "principal@ero.edu" }]
}
```

**School code rules:** 2–40 characters; lowercase letters, digits and hyphens; must not start or end with a hyphen; unique. Some codes are reserved because they'd clash with app routes: `join`, `super-admin`, `api`, `admin`, `signin`, `dashboard` and others (`School::RESERVED_CODES`).

Changing a code changes the school's links; old links stop working.

## Roles

| Role | School | Can |
|---|---|---|
| `super_admin` | — | Schools, shared catalog and question bank, test rules, engine and skill settings. Not school students or results. |
| `content_manager` | — | Catalog and shared questions |
| `admin` | one | Own school's students, results, analytics, school-only questions and import |
| `student` | one | Take tests |
