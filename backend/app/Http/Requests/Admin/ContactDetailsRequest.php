<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

/** What the public Contact us page shows. Empty fields are hidden on the page. */
class ContactDetailsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // route is behind permission:students.manage
    }

    /** @return array<string, array<int, string>> */
    public function rules(): array
    {
        return [
            'email' => ['nullable', 'email', 'max:191'],
            'phone' => ['nullable', 'string', 'regex:/^[0-9+\-\s]{7,20}$/'],
            'whatsapp' => ['nullable', 'string', 'regex:/^[0-9+\-\s]{7,20}$/'],
            'address' => ['nullable', 'string', 'max:300'],
            'hours' => ['nullable', 'string', 'max:120'],
        ];
    }
}
