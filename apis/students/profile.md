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
  "city": "Pune"
}
```

| Field | Rules |
|---|---|
| `name` | 2–120 chars |
| `mobile` | Indian mobile format |
| `currentClass` | integer 6–12 or `null` |
| `board`, `targetExam` | ≤ 64 chars or `null` |
| `city` | ≤ 120 chars or `null` |

`200` → `AuthSession` with the updated `user` and `profile` (`token` is `""`).

Used by `/profile` and by onboarding step 1 ("What are you preparing for?").

Email changes are intentionally not supported here; they need a re-verification flow.
