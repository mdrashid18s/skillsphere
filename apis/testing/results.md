# Results

## Result

`GET /results/{attemptId}` · bearer · verified · owner only · `409 attempt_in_progress` before submission

```json
{
  "data": {
    "attemptId": "8b0e…",
    "title": "Class 12 · Physics · Projectile Motion",
    "labels": { "category": "Class-wise", "class": "Class 12", "board": "CBSE", "subject": "Physics", "topic": "Kinematics", "subtopic": "Projectile Motion" },
    "status": "submitted",
    "score": 132,
    "maxScore": 200,
    "correct": 36,
    "incorrect": 12,
    "unattempted": 2,
    "accuracy": 75.0,
    "timeTakenSeconds": 3120,
    "durationSeconds": 3600,
    "skillScore": 668,
    "skillScoreDelta": 17,
    "percentile": null,
    "topicPerformance": [{ "topic": "Projectile Motion", "subtopic": "Projectile Motion", "correct": 18, "incorrect": 4, "unattempted": 1, "accuracy": 82 }],
    "difficultyPerformance": [{ "difficulty": "easy", "correct": 14, "total": 15 }, { "difficulty": "medium", "correct": 17, "total": 25 }, { "difficulty": "hard", "correct": 5, "total": 10 }],
    "progression": [{ "label": "Q1–10", "accuracy": 90 }, { "label": "Q11–20", "accuracy": 80 }],
    "strengths": ["Projectile Motion"],
    "improvements": ["Motion in a Straight Line"],
    "submittedAt": "2026-11-21T10:52:00+00:00"
  }
}
```

| Field | Definition |
|---|---|
| `score` | `correct × 4 − incorrect × 1` |
| `accuracy` | `correct ÷ attempted × 100` (1 decimal) |
| `skillScore` | Student's **overall** score after this test; `skillScoreDelta` is `null` for the first test |
| `strengths` | Subtopics with ≥ 3 attempted and accuracy ≥ 70% |
| `improvements` | Subtopics with ≥ 3 attempted and accuracy < 55%, or ≥ 4 skipped |
| `progression` | Accuracy per block of 10 questions (the paper is ordered easy → hard) |
| `percentile` | Reserved; `null` until population-level jobs exist |

## Review (answers & explanations)

`GET /results/{attemptId}/review` · only after submission (`409` before)

```json
{
  "data": [{
    "id": "311", "number": 1, "text": "…",
    "options": [{ "key": "A", "text": "4 s" }, { "key": "B", "text": "2 s" }, { "key": "C", "text": "1 s" }, { "key": "D", "text": "3 s" }],
    "selected": "B", "correctOption": "B",
    "explanation": "h = ½gt² ⇒ t = √(2h/g) = 2 s.",
    "topic": "Kinematics", "subtopic": "Projectile Motion", "difficulty": "easy", "marks": 4, "timeSpent": 41
  }]
}
```

Keys use the same displayed order the student saw during the attempt.
