<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class SkillWeightsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'accuracy' => ['required', 'numeric', 'between:0,1'],
            'difficulty' => ['required', 'numeric', 'between:0,1'],
            'consistency' => ['required', 'numeric', 'between:0,1'],
            'speed' => ['required', 'numeric', 'between:0,1'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $v) {
            $sum = array_sum(array_map('floatval', $this->only(['accuracy', 'difficulty', 'consistency', 'speed'])));
            if (abs($sum - 1) > 0.001) {
                $v->errors()->add('weights', 'Weights must add up to 100%.');
            }
        }];
    }
}
