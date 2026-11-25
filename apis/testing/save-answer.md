# Save answer (autosave)

`PUT /attempts/{attemptId}/answers/{questionId}` · bearer · verified · owner only · limiter `autosave`

Idempotent: send the full current state of one question. The frontend sends it whenever a student picks or clears an option, toggles **Mark for Review**, or leaves a question.

## Request (snake_case)

```json
{ "selected_option": "B", "marked_for_review": false, "time_spent": 41 }
```

| Field | Rules |
|---|---|
| `selected_option` | `A`–`D` (displayed key) or `null` to clear. Must be present. |
| `marked_for_review` | boolean |
| `time_spent` | integer seconds on this question (client-measured, informational; capped at the test duration) |

## 200 OK

```json
{ "data": { "savedAt": "2026-11-21T10:17:43+00:00", "serverNow": "2026-11-21T10:17:43+00:00", "status": "in_progress" } }
```

If `status` is not `in_progress`, the attempt is over and the client must stop and open the result.

## Expiry

When the server time is later than `expires_at + grace` (5 s, `TEST_GRACE_SECONDS`), the answer is **not stored**. The attempt is auto-submitted and the response is `200` with `status: "auto_submitted"`.

## Client behaviour (`hooks/useExamSession.ts`)

- Keeps a queue of unsaved answers, one entry per question, so the latest state wins. The queue is mirrored to `localStorage` (`ss_exam_<attemptId>`).
- Network failure: status shows **Offline — answers kept on this device**. The client retries every 4 s and immediately on the browser `online` event.
- On reload: loads `GET /attempts/{id}`, merges any unsynced local answers on top, then flushes them.
- Warns before closing the tab only while something is unsaved.
- `422 invalid_question` — the question isn't in this attempt.
