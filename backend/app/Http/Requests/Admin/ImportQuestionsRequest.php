<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

/**
 * A bulk-import upload (CSV or Word). The file type itself is checked by the importer, so an
 * unsupported file (.doc, .xlsx …) gets the same "how to fix it" report as any other problem.
 */
class ImportQuestionsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'max:20480'],
            'checksum' => ['nullable', 'string', 'size:64'],
            'status' => ['nullable', 'in:draft,review'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'file.required' => 'Choose a CSV or Word file to import.',
            'file.uploaded' => 'The file could not be uploaded. It may be larger than the server allows.',
            'file.max' => 'The file must be 20 MB or smaller. Split the questions into smaller files.',
        ];
    }
}
