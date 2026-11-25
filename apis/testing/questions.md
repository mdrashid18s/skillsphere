# Attempt & questions

`GET /attempts/{attemptId}` · bearer · verified · owner only (others get `404`)

Used to open the exam and to **restore state after a refresh**. If the deadline has passed, the server auto-submits first and returns `status: "auto_submitted"`; the client then redirects to the result.

## 200 OK — `TestAttempt`

```json
{
  "data": {
    "id": "8b0e2c4e-7d1f-4a8e-9a55-0d1f3c2b9e10",
    "title": "Class 12 · Physics · Projectile Motion",
    "selection": { "category": "class", "classId": "7", "boardId": "1", "subjectId": "1", "topicId": "2", "subtopicId": "6" },
    "labels": { "category": "Class-wise", "class": "Class 12", "board": "CBSE", "subject": "Physics", "topic": "Kinematics", "subtopic": "Projectile Motion" },
    "status": "in_progress",
    "totalQuestions": 50,
    "durationMinutes": 60,
    "startedAt": "2026-11-21T10:00:00+00:00",
    "expiresAt": "2026-11-21T11:00:00+00:00",
    "serverNow": "2026-11-21T10:17:42+00:00",
    "questions": [
      {
        "id": "311",
        "number": 1,
        "text": "A stone is thrown horizontally from a cliff 20 m high…",
        "options": [
          { "key": "A", "text": "4 s" }, { "key": "B", "text": "2 s" },
          { "key": "C", "text": "1 s" }, { "key": "D", "text": "3 s" }
        ],
        "marks": 4,
        "topic": "Kinematics",
        "subtopic": "Projectile Motion",
        "difficulty": "easy"
      }
    ],
    "answers": [
      { "questionId": "311", "selected": "B", "markedForReview": false, "visited": true, "timeSpent": 41 }
    ]
  }
}
```

### Guarantees

- No `correctOption`, `is_correct` or `explanation` anywhere in this payload.
- `options[].key` is the **displayed** key for this attempt. The server maps it to the stored option label; `answers[].selected` uses the same displayed keys.

### Client timer

The countdown is display only. The client computes clock skew as `serverNow − Date.now()` at response time and counts down to `expiresAt` (`hooks/useCountdown.ts`). Expiry is enforced by the server → [submit-test.md](submit-test.md).

## History

`GET /attempts` → `AttemptListItem[]`, newest first (max 200). Expired attempts are auto-submitted while listing.

```json
{ "data": [{ "id": "8b0e…", "title": "…", "subject": "Physics", "category": "class", "status": "submitted", "score": 132, "maxScore": 200, "accuracy": 74.4, "submittedAt": "…", "startedAt": "…", "durationSeconds": 3120 }] }
```
