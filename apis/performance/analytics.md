# Platform analytics

`GET /admin/analytics` · permission `analytics.view` → `PlatformAnalytics`

```json
{
  "data": {
    "totals": { "students": 4821, "questions": 784, "attempts": 5120, "avgAccuracy": 63 },
    "attemptsByDay": [{ "date": "2026-10-23T00:00:00+00:00", "attempts": 142 }],
    "subjectAccuracy": [{ "subject": "Physics", "accuracy": 58 }],
    "difficultyMix": { "easy": 260, "medium": 392, "hard": 132 }
  }
}
```

## Source data

`performance_analytics` holds pre-aggregated daily rows, written by the queued `UpdatePerformanceAnalytics` job after each submission:

| dimension | dimension_id | Purpose |
|---|---|---|
| `platform` | `null` | Attempts per day |
| `subject` | subject id | Accuracy by subject |

Columns: `attempts`, `questions_answered`, `questions_correct`, `unique_students`, `avg_accuracy`. `subtopic` and `user` dimensions are reserved for later reports.

Reads are cheap because the dashboard never scans `student_answers` directly. `attempts` in `totals` and `attemptsByDay` cover the last 30 days.
