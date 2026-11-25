# Submit test

`POST /attempts/{attemptId}/submit` · bearer · verified · owner only

Implementation: `AttemptService::submit` → `ResultCalculator::grade` → `SkillScoreService`.

Idempotent: submitting an already-submitted attempt returns its existing result.

## Server behaviour

1. Locks the attempt row (`SELECT … FOR UPDATE`).
2. `submitted_at = min(now, expires_at)`. Status is `auto_submitted` if the deadline had passed or the submit was automatic, otherwise `submitted`.
3. Grades every answer, updates question `attempts_count` / `correct_count`, and writes `test_results`.
4. Updates skill scores: overall, subject and subtopic mastery → [skill-score.md](../performance/skill-score.md).
5. After commit, queues `RecalculateDifficultyStats` (unique per scope) and `UpdatePerformanceAnalytics`.

## 200 OK — `TestResult`

See [results.md](results.md).

## Auto-submission — three independent paths

| Path | Trigger |
|---|---|
| Client | Countdown reaches 0 → calls submit (retries every 5 s if offline) |
| Queue | `AutoSubmitExpiredAttempt` delayed to `expires_at + grace + 1 s` |
| Scheduler | `attempts:sweep-expired` runs every minute (`routes/console.php`) |

In addition, any read or write of an expired attempt (`GET`, `PUT` answer, history, results) auto-submits it first. Run `php artisan schedule:work` (or cron `schedule:run`) and a queue worker in production.

## Frontend

The **Submit Test** button opens a confirmation showing answered, unanswered and marked counts, plus a warning if questions are unanswered. When time runs out, a full-screen "Time's up — submitting…" overlay is shown.
