# Sign in, session, sign out

## Sign in

`POST /auth/signin` · public · limiter `auth`

```json
{ "email": "aarav@example.com", "password": "secret123", "remember": true }
```

`200` → `AuthSession` (same shape as [email verification](email-verification.md)).

`remember` is used by the frontend to choose `localStorage` vs `sessionStorage` for the token; the server issues the same token either way.

| HTTP | code |
|---|---|
| 401 | `invalid_credentials` |
| 403 | `email_unverified` — frontend offers "Verify now", which calls `/auth/email/resend` |
| 403 | `account_suspended` |

Students are routed to `/dashboard`; `admin`/`content_manager` to `/admin`.

## Current session

`GET /auth/me` · bearer token → `200 AuthSession` (`token` is `""` — the client keeps its own).

## Sign out

`POST /auth/signout` · bearer token → `204`. Revokes only the token used for the request.

## Token handling

Sanctum personal access tokens (`personal_access_tokens`) carry the user's role as an ability. The frontend (`services/http.ts`) sends `Authorization: Bearer`, and clears the token on any `401`.

If frontend and API share a registrable domain you can switch to Sanctum's cookie-based SPA auth (`/sanctum/csrf-cookie` + `supports_credentials`), which keeps tokens out of JavaScript.
