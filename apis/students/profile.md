# Profile

The profile row is created automatically when the email is verified (`RegistrationService::verify`).

## Update

`PATCH /profile` · bearer · verified

All fields are optional; send only what changed.

```json
{
  "name": "Aarav Sharma",
  "mobile": "9876543210",
  "currentClass": 12,
  "board": "CBSE",
  "targetExam": "JEE Main",
  "subjectLevels": { "1": "weak", "2": "average", "3": "expert" },
  "city": "Pune",
  "dateOfBirth": "2008-05-14",
  "notifyResults": true,
  "notifyWeekly": false,
  "notifyStreak": true,
  "parentName": "Rajesh Sharma",
  "parentMobile": "9876501234",
  "parentEmail": "parent@example.com"
}
```

| Field | Rules |
|---|---|
| `name` | 2–60 chars, letters/spaces/periods/apostrophes/hyphens |
| `mobile` | Indian mobile format (10 digits starting 6–9) |
| `currentClass` | integer 1–12 or `null` |
| `board`, `targetExam` | ≤ 64 chars or `null` |
| `subjectLevels` | optional map of `<subjectId>` → `"weak" \| "average" \| "expert"` (or `null`) used by adaptive difficulty selection |
| `city` | ≤ 120 chars, letters/spaces/periods/hyphens, or `null` |
| `dateOfBirth` | `Y-m-d` between `1940-01-01` and 2 years ago, or `null` |
| `notifyResults`, `notifyWeekly`, `notifyStreak` | booleans |
| `parentName`, `parentMobile`, `parentEmail` | optional parent/guardian details for WhatsApp & PDF progress reports |

## Enrolled courses

- `GET /profile/courses` · bearer · verified — lists the student's active class/exam tracks.
- `PUT /profile/course` · bearer · verified — switches `activeTrack` (`"class"` or `"exam"`).

`200` → `AuthSession` with the updated `user` and `profile` (`token` is `""`).

Used by `/profile` and by onboarding step 1 ("What are you preparing for?").

Email changes are intentionally not supported here; they need a re-verification flow.
