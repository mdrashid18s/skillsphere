# Student dashboard

`GET /dashboard` · bearer · verified → `DashboardSummary` (`frontend/types/dashboard.ts`)

Implementation: `InsightsController@dashboard` → `InsightsService::dashboard` + `AttemptService::history`.

```json
{
  "data": {
    "isFirstTime": false,
    "skillScore": 651,
    "skillScoreDelta": 7,
    "testsCompleted": 9,
    "averageAccuracy": 56,
    "weeklyGoal": { "completed": 2, "target": 3 },
    "learningProgress": 38,
    "streakDays": 2,
    "recentResults": [
      {
        "id": "8b0e…", "title": "JEE Main · Physics · Projectile Motion", "subject": "Physics",
        "category": "entrance", "status": "submitted", "score": 132, "maxScore": 200,
        "accuracy": 74.4, "submittedAt": "2026-11-19T09:12:00+00:00",
        "startedAt": "2026-11-19T08:20:00+00:00", "durationSeconds": 3120
      }
    ],
    "subjectPerformance": [{ "subject": "Physics", "score": 651, "accuracy": 62, "testsTaken": 4, "trend": 48 }],
    "topicMastery": [{ "subject": "Physics", "topic": "Projectile Motion", "subtopicId": "6", "mastery": 78, "level": "advanced", "questionsAttempted": 31 }],
    "skillHistory": [{ "date": "2026-10-11T09:00:00+00:00", "score": 557 }],
    "recommended": [
      {
        "id": "rec-weak", "title": "Molar Mass", "subject": "Chemistry",
        "reason": "Mastery 41% – strengthen the fundamentals here first.",
        "difficultyHint": "Build foundations",
        "selection": { "category": "entrance", "examId": "2", "subjectId": "2", "topicId": "6", "subtopicId": "11" }
      }
    ]
  }
}
```

## Field notes

| Field | Definition |
|---|---|
| `isFirstTime` | `true` when the student has no submitted tests. The frontend then shows the onboarding dashboard instead of charts — no empty graphs or zero stats. |
| `learningProgress` | Practised subtopics ÷ all subtopics in the subjects the student has taken tests in, as %. |
| `streakDays` | Consecutive days with ≥ 1 submission, ending today (or yesterday). |
| `recommended[].selection` | Deep-links into the wizard: `/test/start?category=…&examId=…&subjectId=…`. The wizard resolves the labels and jumps to the summary. |
| `recommended[].difficultyHint` | `Build foundations` (weakest subtopic) · `Level up` (unpractised subtopic) · `Challenge` (strongest subtopic) |
