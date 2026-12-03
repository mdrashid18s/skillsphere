# Sign up

`POST /auth/signup` · public · limiter `auth`

Creates a student account and handles both standard OTP-after-signup and pre-verified OTP-during-signup flows. If an unverified account with the same email exists it is replaced, so users can retry. A verified account with that email returns `422`.

If the email was already verified in the last 30 minutes via `POST /auth/email/verify-code`, `RegistrationService::register` marks the user verified immediately, creates their `Profile`, applies any referral reward, and returns `{ email, verified: true, session }`. When `auto_password: true` is passed by the modal signup flow (after email OTP verification), `hasAutoPassword` is set so the student can later set their own password from Profile without entering the generated password.

Implementation: `AuthController@signup` → `RegistrationService::register` → `OtpService::issue`.

## Request

```json
{
  "name": "Aarav Sharma",
  "mobile": "9876543210",
  "email": "aarav@example.com",
  "password": "secret123",
  "auto_password": false,
  "referral_code": null
}
```

| Field | Rules |
|---|---|
| `name` | required, 2–60 chars, letters/spaces/periods/apostrophes/hyphens (`SignupRules::NAME`) |
| `mobile` | required, Indian mobile: optional `+91`, then 10 digits starting 6–9 (spaces/dashes stripped) |
| `email` | required, RFC email ≤ 120 chars, lower-cased; unique among verified users |
| `password` | required, 8–72 chars, at least one letter and one number |
| `auto_password` | optional boolean (`true` when auto-generated after inline email OTP verification) |
| `previous_email` | optional nullable email; discards a prior unverified attempt if corrected |
| `referral_code` | optional nullable string ≤ 16 chars |

## 201 Created

```json
{ "data": { "email": "aarav@example.com", "resendAvailableIn": 30 } }
```

No token is issued until the email is verified → [email-verification.md](email-verification.md).

## Errors

```json
{
  "message": "Validation failed",
  "code": "validation_failed",
  "errors": { "email": ["An account with this email already exists."] }
}
```
