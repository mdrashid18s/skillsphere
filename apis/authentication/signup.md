# Sign up

`POST /auth/signup` · public · limiter `auth`

Creates an **unverified** student and emails a 6-digit code (queued `EmailOtpNotification`). If an unverified account with the same email exists it is replaced, so users can retry. A verified account with that email returns `422`.

Implementation: `AuthController@signup` → `RegistrationService::register` → `OtpService::issue`.

## Request

```json
{
  "name": "Aarav Sharma",
  "mobile": "98765 43210",
  "email": "aarav@example.com",
  "password": "secret123",
  "password_confirmation": "secret123"
}
```

| Field | Rules |
|---|---|
| `name` | required, 2–120 chars |
| `mobile` | required, Indian mobile: optional `+91`, then 10 digits starting 6–9 (spaces/dashes stripped) |
| `email` | required, RFC email, lower-cased; unique among verified users |
| `password` | required, ≥ 8 chars, at least one letter and one number, must match `password_confirmation` |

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
