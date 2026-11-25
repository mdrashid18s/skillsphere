# Skill score

A **practice indicator from 0 to 1000** — not an official academic grade, rank or exam prediction. Implementation: `app/Services/Scoring/SkillScoreService.php`.

## Algorithm

For each submitted test:

```
test = 1000 × ( w_d·D + w_a·A + w_c·C + w_s·S )
```

| Component | Default weight | Definition |
|---|---|---|
| D — difficulty-weighted correctness | 0.45 | Σ correct·w ÷ Σ w over **all** questions; w = easy 1.0, medium 1.5, hard 2.2 |
| A — accuracy | 0.30 | correct ÷ attempted |
| C — consistency | 0.15 | 1 − stdev(last ≤ 5 test accuracies, in %) ÷ 50, clamped to 0..1; 0.6 for a first test |
| S — pace | 0.10 | min(1, 72 s ÷ average seconds per attempted question) |

Overall score (exponential moving average, α = 0.3):

```
overall = first test ? test : round(0.7 × previous + 0.3 × test)
```

**Subject score** uses the same moving average over that subject's tests.

**Subtopic mastery** (0–100) is Bayesian-smoothed and difficulty-weighted:

```
mastery = (Σ correct·w + 0.5·k) ÷ (Σ attempted·w + k),  k = 5
```

The prior pulls subtopics with little data toward 50%, so one lucky answer doesn't read as mastery.

Levels: `< 35` beginner · `< 55` developing · `< 70` proficient · `< 85` advanced · else expert. The overall level uses score ÷ 10.

Weights are editable by admins (`PUT /admin/skill-config`, must sum to 1) and stored in `platform_settings.skill_weights`. The constants (difficulty weights, α, k, target pace) live in `config/testing.php → skill`. Changes don't rewrite past results.

## Endpoint

`GET /skill-score` · bearer · verified → `SkillScoreOverview`

```json
{
  "data": {
    "overall": 651,
    "level": "proficient",
    "accuracy": 64,
    "consistency": 78,
    "speed": 91,
    "weights": { "accuracy": 0.3, "difficulty": 0.45, "consistency": 0.15, "speed": 0.1 },
    "subjects": [{ "subject": "Physics", "score": 651, "accuracy": 62, "testsTaken": 4, "trend": 48 }],
    "topics": [{ "subject": "Physics", "topic": "Projectile Motion", "subtopicId": "6", "mastery": 78, "level": "advanced", "questionsAttempted": 31 }],
    "history": [{ "date": "2026-10-11T09:00:00+00:00", "score": 557 }]
  }
}
```

`accuracy`, `consistency` and `speed` are averages of the last 5 tests, as %. `trend` is the current subject score minus the average test score older than 30 days.
