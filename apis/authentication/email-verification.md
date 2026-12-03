# Email verification (OTP)

Codes are 6 digits, stored as a bcrypt hash in `email_verifications`, valid 10 minutes, max 5 wrong attempts, 30 s resend cooldown (all in `config/testing.php → otp`). Codes are sent strictly via email and are never returned to the client.

## Pre-signup inline OTP (Modal flow)

1. `POST /auth/email/send-otp` (`throttle:otp-resend`): sends a 6-digit OTP to an unverified or new email (`{ "email": "aarav@example.com" }`) and returns `{ "data": { "email": "aarav@example.com", "resendAvailableIn": 30 } }`. Returns `422 already_registered` if a verified account already exists.
2. `POST /auth/email/verify-code` (`throttle:otp-verify`): auto-verifies `{ "email", "code" }` when all 6 digits are entered and returns `{ "data": { "verified": true, "email": "aarav@example.com" } }`. Subsequent `POST /auth/signup` within 30 minutes creates a verified session directly.

## Verify (legacy / direct link)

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
      "role": "student", "emailVerifiedAt": "2026-11-21T10:02:11+00:00",
      "hasAutoPassword": false, "twoFactorEnabled": false,
      "createdAt": "2026-11-21T10:00:40+00:00"
    },
    "profile": {
      "userId": "12", "avatarUrl": null, "currentClass": null, "board": null,
      "targetExam": null, "activeTrack": null, "subjectLevels": {},
      "city": null, "dateOfBirth": null,
      "notifyResults": true, "notifyWeekly": false, "notifyStreak": true,
      "parentName": null, "parentMobile": null, "parentEmail": null, "testsCompleted": 0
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

- `components/auth/AuthModal.tsx`: inline "Send OTP" button and 6-digit OTP input that auto-verifies on the 6th digit, auto-generates a password on verified signup, and directs to `/onboarding`.
- `components/auth/OtpInput.tsx`: shared 6-digit OTP input used by verification & password reset flows.
