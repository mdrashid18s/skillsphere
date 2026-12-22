<?php

namespace App\Http\Requests\Admin;

use App\Models\Announcement;
use App\Services\Email\RichText;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Add / edit an announcement.
 * action: "draft" keeps it for later, "publish" puts it out (now, or at publishAt when that is ahead).
 * audience: "class" (School) with classId, or "entrance" with examId (empty id = all of that side); "all" = every student.
 */
class AnnouncementRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** Largest formatted message we keep (the JSON of the editor). */
    private const MAX_BODY_BYTES = 300_000;

    protected function prepareForValidation(): void
    {
        // The editor sends the formatted message as `body`; older callers send plain `content` only.
        $body = is_array($this->input('body')) ? RichText::clean($this->input('body'), media: false) : null;
        $content = self::plainText($body ? RichText::plain($body) : (string) $this->input('content'));
        if (! $body && $content !== '') {
            $body = RichText::fromPlain($content);
        }
        $audience = $this->input('audience') ?: Announcement::FOR_ALL;
        $this->merge([
            'title' => trim((string) preg_replace('/\s+/u', ' ', (string) $this->input('title'))),
            'content' => $content,
            'body' => $body,
            'priority' => $this->input('priority') ?: Announcement::NORMAL,
            'audience' => $audience,
            // Only the dropdown of the chosen side counts; empty = all classes / all exams.
            'classId' => $audience === Announcement::FOR_CLASS ? ($this->input('classId') ?: null) : null,
            'examId' => $audience === Announcement::FOR_ENTRANCE ? ($this->input('examId') ?: null) : null,
            'action' => $this->input('action') ?: 'draft',
            'publishAt' => $this->input('publishAt') ?: null,
            'expiresAt' => $this->input('expiresAt') ?: null,
        ]);
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'min:3', 'max:160'],
            'content' => ['required', 'string', 'min:3', 'max:5000'],
            // Always made from the words above when they are there, so an empty message is reported once, on `content`.
            'body' => ['nullable', 'array', function (string $attribute, mixed $value, \Closure $fail): void {
                if (strlen((string) json_encode($value)) > self::MAX_BODY_BYTES) {
                    $fail('The message has too much formatting. Make it shorter.');
                }
            }],
            'priority' => ['required', Rule::in(Announcement::PRIORITIES)],
            'audience' => ['required', Rule::in(Announcement::AUDIENCES)],
            'classId' => ['nullable', 'integer', Rule::exists('classes', 'id')],
            'examId' => ['nullable', 'integer', Rule::exists('entrance_exams', 'id')],
            'action' => ['required', Rule::in(['draft', 'publish'])],
            // Empty = out now; a set time must be ahead (5 minutes allowed for the trip from the browser).
            'publishAt' => ['nullable', 'date', 'after_or_equal:'.now()->subMinutes(5)->toIso8601String()],
            'expiresAt' => ['nullable', 'date', 'after:now', $this->input('publishAt') ? 'after:publishAt' : 'nullable'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'title.required' => 'Give the announcement a title.',
            'title.min' => 'Write at least 3 characters.',
            'title.max' => 'Keep the title under 160 characters.',
            'content.required' => 'Write the announcement.',
            'content.min' => 'Write at least 3 characters.',
            'content.max' => 'Keep it under 5,000 characters.',            'priority.in' => 'Choose Normal, Important or Urgent.',
            'audience.in' => 'Choose School or Entrance.',
            'classId.*' => 'Choose a class from the list.',
            'examId.*' => 'Choose an exam from the list.',
            'publishAt.date' => 'Choose a valid date.',
            'publishAt.after_or_equal' => 'Choose today or a later date.',
            'expiresAt.date' => 'Choose a valid date and time.',
            'expiresAt.after' => 'The expiry must be later than now and than the publish time.',
        ];
    }

    /** Same line endings everywhere, at most one empty line in a row, no blank edges. */
    private static function plainText(string $text): string
    {
        $text = str_replace("\r\n", "\n", $text);

        return trim((string) preg_replace("/\n{3,}/", "\n\n", $text));
    }
}
