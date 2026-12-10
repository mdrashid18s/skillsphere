# SkillSphere API v1

REST API served by the Laravel app in `backend/`, consumed by the Next.js app in `frontend/` through `frontend/services/*.service.ts`.

| | |
|---|---|
| Base URL | `{APP_URL}/api/v1` (frontend: `NEXT_PUBLIC_API_URL`) |
| Format | JSON, UTF-8. Keys in responses are **camelCase** and match `frontend/types/*.ts`. |
| Auth | Laravel Sanctum personal access token: `Authorization: Bearer <token>` |
| School | `—` | Global platform (students sign up directly and pick their class or entrance exam). |
| IDs | Strings. Attempts use a UUID (`public_id`); catalog/question ids are numeric strings. |
| Time | ISO 8601 with offset, server clock. |

## Envelopes

Success:

```json
{ "data": { ... }, "meta": { "page": 1, "perPage": 50, "total": 120 } }
```

`meta` appears only on paginated lists. `204 No Content` has no body.

Error:

```json
{ "message": "Human readable message", "code": "machine_code", "errors": { "field": ["message"] } }
```

`errors` appears only when there are field-level details.

### Error codes

| HTTP | code | When |
|---|---|---|
| 401 | `unauthenticated` | Missing/expired token |
| 401 | `invalid_credentials` | Wrong email or password |
| 403 | `email_unverified` | Account exists but email not verified |
| 403 | `account_suspended` | Suspended by an admin |
| 403 | `forbidden` | Role lacks the permission |
| 409 | `attempt_in_progress` | Starting a test while another is running (`errors.attemptId[0]` = running attempt) / reading results before submission |
| 409 | `already_verified` | Verifying an already verified email |
| 410 | `otp_missing` / `otp_expired` | No pending code / code expired |
| 422 | `validation_failed` | Request validation; see `errors` |
| 422 | `otp_invalid` | Wrong code (message says attempts left) |
| 422 | `already_registered` | Pre-signup OTP requested for an already verified email |
| 422 | `insufficient_questions` | Not enough active questions for the selection |
| 422 | `invalid_question` | Question not part of this attempt |
| 429 | `otp_locked` / `otp_throttled` / `rate_limited` | Too many attempts / resend cooldown / route rate limit |

## Rate limits

| Limiter | Limit | Routes |
|---|---|---|
| `auth` | 10/min per IP | `/auth/signup`, `/auth/signin`, `/auth/email/verify` |
| `otp-resend` | 3/min per email+IP | `/auth/email/resend` (plus a 30 s cooldown per code) |
| `attempt-start` | 10/min per user | `POST /attempts` |
| `autosave` | 240/min per user | `PUT /attempts/{id}/answers/{questionId}` |

## Endpoint index

| Method | Path | Doc |
|---|---|---|
| POST | `/auth/signup`, `/auth/check-email` | [authentication/signup.md](authentication/signup.md) |
| POST | `/auth/email/send-otp`, `/auth/email/verify-code`, `/auth/email/verify`, `/auth/email/resend` | [authentication/email-verification.md](authentication/email-verification.md) |
| POST | `/auth/signin`, `/auth/signout`, `/auth/password/forgot`, `/auth/password/reset`, `/auth/2fa/*` · PUT `/auth/password` · GET `/auth/me` | [authentication/signin.md](authentication/signin.md) |
| PATCH | `/profile` · GET `/profile/courses` · PUT `/profile/course` | [students/profile.md](students/profile.md) |
| GET | `/dashboard`, `/streak`, `/progress`, `/progress/subjects/{subject}`, `/progress/topics/{topic}/mistakes` | [students/dashboard.md](students/dashboard.md) |
| GET | `/catalog/*`, `/public/catalog`, `/public/catalog/{category}/{slug}` | [testing/categories.md](testing/categories.md) |
| GET | `/tests/config`, `/tests/modes` | [testing/test-configuration.md](testing/test-configuration.md) |
| POST | `/attempts` · GET `/attempts/active` · POST `/attempts/{id}/continue-here`, `focus-lost`, `events` | [testing/start-test.md](testing/start-test.md) |
| GET | `/attempts/{id}` · GET `/attempts` | [testing/questions.md](testing/questions.md) |
| PUT | `/attempts/{id}/answers/{questionId}` | [testing/save-answer.md](testing/save-answer.md) |
| POST | `/attempts/{id}/submit` | [testing/submit-test.md](testing/submit-test.md) |
| GET | `/results/{id}`, `/results/{id}/review`, `/results/{id}/compare` | [testing/results.md](testing/results.md) |
| GET | `/plans`, `/subscription`, `/subscription/receipts/*` · POST `/subscription/requests`, `/subscription/checkout*`, `/subscription/coupon`, `/subscription/cart` | Subscriptions & cart |
| GET | `/notes/*`, `/leaderboard`, `/leaderboard/overall` (rank within the student's badge group: points → practice level → practice % → marks → accuracy → average %), `/mistakes`, `/referrals`, `/notifications` · GET/POST `/public/contact`, `/public/captcha` | Student tools & content |
| — | Adaptive engine design | [performance/adaptive-engine.md](performance/adaptive-engine.md) |
| GET | `/admin/analytics`, `/admin/revenue`, `/admin/activity/*`, `/admin/test-logs/*` | [performance/analytics.md](performance/analytics.md) |
| * | `/admin/*` (students, parent-report, catalog, notes, questions, subscriptions, coupons, plans, test-rules, adaptive) | [admin/README.md](admin/README.md) |

## Security rules the API guarantees

1. Correct answers and explanations are **never** included in attempt payloads. They are only served by `GET /results/{id}/review` after the attempt is submitted.
2. Options are shuffled per attempt and relabelled A, B, C… (a question has 2 to 6 options, A–F), so stored option labels don't leak either.
3. Timing is enforced by the server: `expires_at` is fixed at start; answers after `expires_at + 5 s` are refused and the attempt is auto-submitted. A delayed queue job plus a once-a-minute scheduled sweep (`attempts:sweep-expired`) submit abandoned attempts.
4. Attempts belonging to another user respond `404`, so ids can't be probed.
5. OTP codes are stored hashed, expire after 10 minutes, lock after 5 wrong tries and have a 30 s resend cooldown.

## Demo mode (frontend only)

With `NEXT_PUBLIC_DEMO_MODE=true` the frontend uses `frontend/services/demo/*`, an in-browser adapter that implements this same contract with sample data in `localStorage`. **Nothing is sent to a server in this mode**, and the answer key is necessarily in the browser bundle — use it only for demos and UI work. Set `NEXT_PUBLIC_DEMO_MODE=false` to call this API.
