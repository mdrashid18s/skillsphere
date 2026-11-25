# Adaptive question engine

Code: `backend/app/Services/AdaptiveEngine/`. Config: `config/testing.php → adaptive`, overridable from the admin panel (`platform_settings.adaptive`) and per scope (`difficulty_settings.config`).

## Scope

Statistics and the difficulty mix are kept separately for every

```
Class/Exam + Subject + Topic + Subtopic
```

Each scope is one `difficulty_settings` row keyed `class:{id}|subject:{id}|topic:{id}|subtopic:{id}` (or `exam:{id}|…`), built by `ScopeKey`.

## Every question carries

category · class or exam · subject · topic · subtopic · difficulty (`easy|medium|hard`) · text · four options · correct answer · explanation · marks — plus `attempts_count`, `correct_count` and nullable `irt_difficulty` / `irt_discrimination` for future calibration.

## Generating a paper

`AdaptiveEngineService::mixFor(test, student)`:

1. Start from the scope's current mix (default easy 30% · medium 50% · hard 20%).
2. **Personal adjustment** — only if the student has ≥ 20 answered questions in this subtopic. If their own correct rate is above 0.75 or below 0.45, shift by `max_step × personal_weight × 2` (default 0.06).
3. Normalise. `TestGenerationService` turns the mix into counts (e.g. 15/25/10) and picks questions as described in [start-test.md](../testing/start-test.md).

The mix used is saved on the attempt (`test_attempts.difficulty_mix`, `engine_strategy`) for auditing.

## Recalculating a scope

After every submission the queue runs `RecalculateDifficultyStats`, unique per scope so bursts collapse into one run. `AdaptiveEngineService::recalculate`:

1. Aggregates answers for the scope in the rolling window (`window_days`, default 30): answered, correct, distinct students, and per-difficulty counts.
2. Asks the strategy for a recommendation.
3. Stores the stats, the decision and the new mix.

### ThresholdStrategy (current)

| Condition | Decision | Mix change |
|---|---|---|
| answered < `min_sample_size` (200) **or** students < `min_unique_students` (20) | `insufficient_data` | none |
| correct rate > `increase_threshold` (0.75) | `increase` | move `max_step` (0.10) out of *easy*: half to *hard*, half to *medium* |
| correct rate < `decrease_threshold` (0.45) | `decrease` | move `max_step` out of *hard*: half to *easy*, half to *medium* |
| otherwise | `hold` | none |

Safeguards:

- No change is ever based on a single student or a small sample (both minimums must be met).
- Each bucket keeps at least 10% (`min_bucket`).
- The mix moves at most once per `min_recalc_interval_hours` (6 h), so steps don't compound on every submission. Statistics still refresh each run.

## Extending to IRT

Implement `Contracts\DifficultyStrategy`:

```php
interface DifficultyStrategy {
    public function name(): string;
    public function recommend(ScopeStatistics $stats, array $currentMix, array $config): Recommendation;
}
```

Then register it in `AdaptiveEngineService::strategy()` (e.g. `irt_2pl`) and allow it in `AdaptiveConfigRequest`.

An IRT strategy would:

1. Calibrate `questions.irt_difficulty` / `irt_discrimination` with a nightly job over `student_answers`.
2. Estimate student ability θ from their answers.
3. Select items with maximum information at θ.

`ScopeStatistics::$byDifficulty` and the per-question counters are already collected for that work. A per-item selection strategy would also replace the bucket counting in `TestGenerationService::buildPaper`.

## Admin endpoints

- `GET /admin/adaptive/stats` → `DifficultyScopeStats[]`
- `GET /admin/adaptive/config` and `PUT /admin/adaptive/config` → `AdaptiveEngineConfig` (camelCase)

See [admin/README.md](../admin/README.md).
