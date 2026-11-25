<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class AdaptiveConfigRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'strategy' => ['required', 'in:threshold'], // extend when IRT strategies are registered
            'minSampleSize' => ['required', 'integer', 'min:30'],
            'minUniqueStudents' => ['required', 'integer', 'min:5'],
            'increaseThreshold' => ['required', 'numeric', 'between:0,1', 'gt:decreaseThreshold'],
            'decreaseThreshold' => ['required', 'numeric', 'between:0,1'],
            'maxStep' => ['required', 'numeric', 'between:0.01,0.3'],
            'windowDays' => ['required', 'integer', 'between:1,365'],
            'personalWeight' => ['required', 'numeric', 'between:0,1'],
        ];
    }

    /** camelCase API → snake_case config keys */
    public function toConfig(): array
    {
        return [
            'strategy' => $this->input('strategy'),
            'min_sample_size' => $this->integer('minSampleSize'),
            'min_unique_students' => $this->integer('minUniqueStudents'),
            'increase_threshold' => (float) $this->input('increaseThreshold'),
            'decrease_threshold' => (float) $this->input('decreaseThreshold'),
            'max_step' => (float) $this->input('maxStep'),
            'window_days' => $this->integer('windowDays'),
            'personal_weight' => (float) $this->input('personalWeight'),
        ];
    }
}
