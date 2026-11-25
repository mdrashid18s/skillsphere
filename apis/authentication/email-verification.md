# Email verification (OTP)

Codes are 6 digits, stored as a bcrypt hash in `email_verifications`, valid 10 minutes, max 5 wrong attempts, 30 s resend cooldown (all in `config/testing.php → otp`).

## Verify

`POST /auth/email/verify` · public · limiter `auth`

```json
{ "email": "aarav@example.com", "code": "482913" }
```

On success the email is marked verified, the **profile is created**, and a Sanctum token is issued.

### 200 OK — `AuthSession`

```json
{
  "data": {
    "token": "12|Xr3…",
    "user": {
      "id": "12", "name": "Aarav Sharma", "email": "aarav@example.com", "mobile": "9876543210",
      "role": "student", "emailVerifiedAt": "2026-11-21T10:02:11+00:00", "createdAt": "2026-11-21T10:00:40+00:00"
    },
    "profile": {
      "userId": "12", "avatarUrl": null, "currentClass": null, "board": null,
      "targetExam": null, "city": null, "testsCompleted": 0
    }
  }
}
```

### Errors

| HTTP | code | Meaning |
|---|---|---|
| 422 | `otp_invalid` | Wrong code — `message` includes attempts left |
| 429 | `otp_locked` | 5 wrong attempts — request a new code |
| 410 | `otp_expired` / `otp_missing` | Request a new code |
| 409 | `already_verified` | Sign in instead |
| 404 | `not_found` | No account for that email |

## Resend

`POST /auth/email/resend` · public · limiter `otp-resend`

```json
{ "email": "aarav@example.com" }
```

`200` → `{ "data": { "email": "aarav@example.com", "resendAvailableIn": 30 } }`

`429 otp_throttled` while the cooldown is running (`message` says how many seconds). Issuing a new code invalidates the previous one.

## Frontend

`components/auth/VerifyEmailForm.tsx` + `OtpInput.tsx`: paste support, auto-submit on the 6th digit, shake on error, cooldown timer, success animation, then `/onboarding`.
