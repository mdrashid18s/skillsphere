# Test configuration

## Wizard flow (frontend)

`/test/start` → choose **Class-Wise Test** or **Entrance Exam Test** → step-by-step:

| Class-wise | Entrance |
|---|---|
| Class → Board → Subject → Topic → Subtopic | Exam → Subject → Topic → Subtopic |

Each step loads its options from [categories.md](categories.md). Changing a step clears the later ones. A breadcrumb shows every choice and lets the student jump back. The last step leads to a summary, then **Start Test** calls [start-test.md](start-test.md).

Deep links prefill the wizard: `/test/start?category=entrance&examId=2&subjectId=1&topicId=2&subtopicId=6`.

## Rules

`GET /tests/config` · bearer · verified

```json
{ "data": { "totalQuestions": 50, "durationMinutes": 60, "marksPerQuestion": 4, "negativeMarks": 1 } }
```

Admins change these in **Admin → Test Settings** (`PUT /admin/test-rules`, see [admin/catalog.md](../admin/catalog.md#test-rules)). The defaults come from `config/testing.php` (`TEST_TOTAL_QUESTIONS`, `TEST_DURATION_MINUTES`). Each started attempt snapshots the rules into its `tests` row, so changes never affect attempts already running.
