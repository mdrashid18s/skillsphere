<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** PUT /admin/badges — the points & badges rules from the admin Points & Badges page. */
class BadgeRulesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $keys = array_column(config('badges.tiers', []), 'key');

        return [
            'enabled' => ['required', 'boolean'],
            'classLevels' => ['present', 'array'],
            'classLevels.*' => ['integer', 'between:1,20'],
            'examIds' => ['present', 'array'],
            'examIds.*' => ['integer', 'exists:entrance_exams,id'],
            'freeTests' => ['required', 'boolean'],
            'allPlans' => ['required', 'boolean'],
            'planIds' => ['present', 'array'],
            'planIds.*' => ['integer', 'exists:plans,id'],
            'points' => ['required', 'array', 'min:1', 'max:20'],
            'points.*.min' => ['required', 'integer', 'between:0,100'],
            'points.*.max' => ['required', 'integer', 'between:0,100', 'gte:points.*.min'],
            'points.*.points' => ['required', 'integer', 'between:0,1000'],
            'tiers' => ['required', 'array', 'size:'.count($keys)],
            'tiers.*.key' => ['required', 'distinct', Rule::in($keys)],
            'tiers.*.name' => ['required', 'string', 'max:30'],
            'tiers.*.levels' => ['required', 'integer', 'between:1,10'],
            'tiers.*.step' => ['nullable', 'integer', 'between:1,100000'],
            'tiers.*.color' => ['nullable', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ];
    }

    public function messages(): array
    {
        return [
            'points.*.max.gte' => 'The "to" percentage must be at least the "from" percentage.',
            'tiers.*.color.regex' => 'Use a colour like #B45309.',
        ];
    }

    /** The bands must cover 0–100% once each, and every tier but the last needs points per level. */
    public function after(): array
    {
        return [
            function (Validator $validator) {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }
                $covered = array_fill(0, 101, 0);
                foreach ((array) $this->input('points') as $band) {
                    for ($p = (int) $band['min']; $p <= (int) $band['max']; $p++) {
                        $covered[$p]++;
                    }
                }
                $overlap = array_keys(array_filter($covered, fn ($n) => $n > 1));
                $missing = array_keys(array_filter($covered, fn ($n) => $n === 0));
                if ($overlap) {
                    $validator->errors()->add('points', "Two bands both include {$overlap[0]}%. Each percentage can be in one band only.");
                } elseif ($missing) {
                    $validator->errors()->add('points', "No band includes {$missing[0]}%. The bands must cover 0 to 100%.");
                }

                $tiers = array_values((array) $this->input('tiers'));
                foreach ($tiers as $i => $tier) {
                    $last = $i === count($tiers) - 1;
                    if ((! $last || (int) $tier['levels'] > 1) && empty($tier['step'])) {
                        $validator->errors()->add("tiers.{$i}.step", "Enter the points per level for {$tier['name']}.");
                    }
                }
            },
        ];
    }

    /** camelCase API → BadgeRules keys */
    public function toRules(): array
    {
        return [
            'enabled' => $this->boolean('enabled'),
            'class_levels' => array_map('intval', (array) $this->input('classLevels', [])),
            'exam_ids' => array_map('intval', (array) $this->input('examIds', [])),
            'free_tests' => $this->boolean('freeTests'),
            'all_plans' => $this->boolean('allPlans'),
            'plan_ids' => array_map('intval', (array) $this->input('planIds', [])),
            'points' => (array) $this->input('points'),
            'tiers' => (array) $this->input('tiers'),
        ];
    }
}
