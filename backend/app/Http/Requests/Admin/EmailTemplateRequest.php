<?php

namespace App\Http\Requests\Admin;

use App\Models\EmailFile;
use App\Models\EmailTemplate;
use App\Services\Email\EmailBuilder;
use App\Services\Email\RichText;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** The editor's fields: to add or change a template, and to preview or test it before saving. */
class EmailTemplateRequest extends FormRequest
{
    private const MAX_IMAGES = 10;

    private const MAX_PDFS = 5;

    /** Everything together, in bytes. Gmail refuses an email above 25 MB, and files grow by a third on the way. */
    private const MAX_FILES_SIZE = 12 * 1024 * 1024;

    public function authorize(): bool
    {
        return true;
    }

    /** Which email it is for: in the address, or already known from the template. */
    public function email(): string
    {
        $template = $this->route('template');

        return $template instanceof EmailTemplate ? $template->email : (string) $this->route('email');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            ...array_map(self::cleanText(...), $this->only('name', 'subject', 'button')),
            'heading' => RichText::clean($this->input('heading'), line: true),
            'body' => RichText::clean($this->input('body')),
            'note' => RichText::clean($this->input('note')),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $words = function (string $field, mixed $value, Closure $fail): void {
            if ($unknown = EmailBuilder::unknownPlaceholders($this->email(), is_array($value) ? RichText::plain($value) : (string) $value)) {
                $fail('{'.$unknown[0].'} does not work in this email. Use: {'.implode('}, {', array_keys(config("emails.types.{$this->email()}.placeholders"))).'}.');
            }
        };
        $length = fn (int $max) => function (string $field, mixed $value, Closure $fail) use ($max): void {
            if (mb_strlen(RichText::plain($value)) > $max || strlen((string) json_encode($value)) > 300_000) {
                $fail("The text is too long. Use at most {$max} characters.");
            }
        };
        $link = (bool) config("emails.types.{$this->email()}.link");

        return [
            'name' => [$this->is('*/preview', '*/test') ? 'nullable' : 'required', 'string', 'min:2', 'max:60', 'not_regex:/[<>]/'],
            'design' => ['required', Rule::in(array_keys(config('emails.designs')))],
            'color' => ['required', 'regex:/^#[0-9A-F]{6}$/iD'],
            'icon' => ['present', 'nullable', Rule::in(array_keys(config('emails.icons')))],
            'font' => ['required', Rule::in(array_keys(config('emails.fonts')))],
            ...self::logoRules('logo.'),
            'logo' => ['required', 'array:file,size,align,name'],
            'subject' => ['required', 'string', 'max:150', 'not_regex:/[<>]/', $words],
            // Already cleaned: see prepareForValidation.
            'heading' => ['required', 'array', $length(120), $words],
            'body' => ['required', 'array', $length(10000), $words],
            'note' => ['nullable', 'array', $length(3000), $words],
            'attachments' => ['present', 'array', 'max:'.self::MAX_PDFS],
            'attachments.*' => ['integer', 'distinct', Rule::exists('email_files', 'id')->where('kind', EmailFile::PDF)],
            'button' => [$link ? 'required' : 'exclude', 'string', 'max:40', 'not_regex:/[<>{}]/'],
        ];
    }

    /** @return array<string, mixed> for the logo of one template, or of all (EmailController::logo) */
    public static function logoRules(string $prefix = ''): array
    {
        return [
            "{$prefix}file" => ['present', 'nullable', 'integer', Rule::exists('email_files', 'id')->where('kind', EmailFile::IMAGE)],
            "{$prefix}size" => ['present', 'nullable', 'integer', 'between:20,160'],
            "{$prefix}align" => ['present', 'nullable', Rule::in(['left', 'center', 'right'])],
            "{$prefix}name" => ['required', 'boolean'],
        ];
    }

    /** @return list<callable> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $template = $this->template();
            $images = array_unique([...RichText::files($template->body), ...RichText::files($template->note)]);
            $files = EmailFile::query()->findMany($template->fileIds());
            if (count($images) > self::MAX_IMAGES) {
                $validator->errors()->add('body', 'Use at most '.self::MAX_IMAGES.' pictures.');
            } elseif ($files->where('kind', EmailFile::IMAGE)->whereIn('id', $images)->count() < count($images)) {
                $validator->errors()->add('body', 'A picture in the text is no longer there. Delete it and add it again.');
            } elseif ($files->sum('size') > self::MAX_FILES_SIZE) {
                $validator->errors()->add('attachments', 'The files are too big to send together. Use at most 12 MB.');
            }
        }];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.required' => 'Please give the template a name.',
            'name.min' => 'The name is too short.',
            'subject.required' => 'Please write the subject.',
            'heading.required' => 'Please write the heading.',
            'body.required' => 'Please write the message.',
            'button.required' => 'Please write the words on the button.',
            'button.not_regex' => 'Use plain words on the button.',
            'attachments.max' => 'Attach at most '.self::MAX_PDFS.' files.',
            'attachments.*.exists' => 'A file is no longer there. Remove it and add it again.',
            'logo.file.exists' => 'The logo is no longer there. Add it again.',
            'color.regex' => 'Choose a colour.',
            '*.not_regex' => 'The signs < and > are not allowed.',
        ];
    }

    /** Not saved yet. */
    public function template(): EmailTemplate
    {
        return new EmailTemplate(['email' => $this->email()] + $this->validated());
    }

    /** One line: spaces collapsed, ends trimmed; empty becomes null. */
    private static function cleanText(mixed $value): ?string
    {
        $text = is_scalar($value) ? trim((string) preg_replace('/\s+/u', ' ', (string) $value)) : '';

        return $text === '' ? null : $text;
    }
}
