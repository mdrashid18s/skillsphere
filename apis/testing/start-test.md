# Start a test

`POST /attempts` · bearer · verified · limiter `attempt-start`

Implementation: `AttemptController@store` → `AttemptService::start` → `TestGenerationService` + `AdaptiveEngineService::mixFor`.

## Request (snake_case)

```json
{
  "category": "class",
  "class_id": 7,
  "board_id": 1,
  "subject_id": 1,
  "topic_id": 2,
  "subtopic_id": 6
}
```

For `category: "entrance"` send `exam_id` instead of `class_id` / `board_id`.

Validation also checks the chain is consistent: the subtopic must belong to the topic, the topic to the subject, and the subject must be offered for that class or exam.

## What the server does

1. Locks the student row and refuses if another attempt is in progress (`409 attempt_in_progress`, `errors.attemptId[0]` = running attempt id). An expired running attempt is auto-submitted first.
2. Finds or creates the `tests` row for the scope.
3. Gets the difficulty mix from the adaptive engine → [adaptive-engine.md](../performance/adaptive-engine.md).
4. Picks 50 active questions: the chosen subtopic first, then sibling subtopics in the same topic, then the rest of the subject. Questions seen in the student's last 5 attempts are used last. The paper is ordered easy → hard.
5. Shuffles option order per question (`student_answers.option_order`).
6. Fixes `started_at = now()` and `expires_at = now() + 60 min`.
7. Queues `AutoSubmitExpiredAttempt` delayed to `expires_at + grace`.

## 201 Created — `TestAttempt`

Same payload as `GET /attempts/{id}` → [questions.md](questions.md).

## Errors

| HTTP | code |
|---|---|
| 409 | `attempt_in_progress` |
| 422 | `validation_failed` (e.g. `errors.subtopic_id`) |
| 422 | `insufficient_questions` — fewer than 50 active questions for the subject and scope |

## Active attempt

`GET /attempts/active` → `{ "data": TestAttempt | null }`. The student shell uses it to show a "Resume test" banner.
