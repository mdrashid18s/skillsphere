# Adaptive engine & skill score settings (admin)

## Scope monitor

`GET /admin/adaptive/stats` · `adaptive.manage` → `DifficultyScopeStats[]`, sorted by sample size (max 500)

```json
{
  "data": [{
    "scopeKey": "exam:2|subject:1|topic:1|subtopic:2",
    "scopeLabel": "JEE Main · Physics · Kinematics · Projectile Motion",
    "sampleSize": 2140,
    "uniqueStudents": 96,
    "correctRate": 0.81,
    "distribution": { "easy": 0.2, "medium": 0.55, "hard": 0.25 },
    "recommendation": "increase",
    "lastRecalculatedAt": "2026-11-21T09:00:00+00:00"
  }]
}
```

`recommendation` is one of `increase`, `hold`, `decrease` or `insufficient_data`.

## Engine settings

`GET /admin/adaptive/config` · `PUT /admin/adaptive/config` · `adaptive.manage`

```json
{
  "strategy": "threshold",
  "minSampleSize": 200,
  "minUniqueStudents": 20,
  "increaseThreshold": 0.75,
  "decreaseThreshold": 0.45,
  "maxStep": 0.1,
  "windowDays": 30,
  "personalWeight": 0.3
}
```

| Field | Rules |
|---|---|
| `minSampleSize` | ≥ 30 |
| `minUniqueStudents` | ≥ 5 |
| `increaseThreshold` | 0–1, must be greater than `decreaseThreshold` |
| `decreaseThreshold` | 0–1 |
| `maxStep` | 0.01–0.30 |
| `windowDays` | 1–365 |
| `personalWeight` | 0–1 |

Settings are stored in `platform_settings.adaptive` and apply from the next recalculation. Semantics: [../performance/adaptive-engine.md](../performance/adaptive-engine.md).

## Skill score weights

`GET /admin/skill-config` · `PUT /admin/skill-config` · `skill.configure`

```json
{ "accuracy": 0.3, "difficulty": 0.45, "consistency": 0.15, "speed": 0.1 }
```

Each weight is 0–1, and together they must sum to 1 (`422` otherwise). Formula: [../performance/skill-score.md](../performance/skill-score.md).
