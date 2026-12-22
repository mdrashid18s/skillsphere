<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\EmailTemplateRequest;
use App\Models\EmailFile;
use App\Models\EmailTemplate;
use App\Notifications\TemplateTestNotification;
use App\Services\Email\EmailBuilder;
use App\Services\Email\EmailFileStore;
use App\Services\Email\RichText;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\Rule;
use Throwable;

/**
 * Settings → Email Templates: SkillSphere's emails and their templates (permission "emails"). Each email has
 * many templates and one in use.
 */
class EmailController extends Controller
{
    private const MAX_TEMPLATES = 30;

    public function __construct(private readonly EmailBuilder $builder) {}

    /** GET /admin/emails: every email, and the designs, colours, icons and fonts to choose from. */
    public function index(): JsonResponse
    {
        $active = EmailTemplate::query()->where('active', true)->get(['email', 'name', 'color', 'icon'])->keyBy('email');

        return $this->ok([
            'emails' => collect(config('emails.types'))->map(fn (array $t, string $key) => [
                'key' => $key,
                'label' => $t['label'],
                'when' => $t['when'],
                'to' => $t['to'],
                // What the system puts in by itself, with made-up values.
                'code' => $t['sample']['code'] ?? null,
                'details' => collect($t['sample']['details'])->map(fn (string $value, string $label) => ['label' => $label, 'value' => $value])->values(),
                'hasCode' => isset($t['sample']['code']),
                'hasButton' => $t['link'],
                'placeholders' => collect($t['placeholders'])->map(fn (string $label, string $word) => ['word' => $word, 'label' => $label])->values(),
                'inUse' => $active->get($key)?->only('name', 'color', 'icon'),
                'starter' => $this->describe($this->builder->starter($key)),
            ])->values(),
            'designs' => collect(config('emails.designs'))->map(fn (array $d, string $key) => ['key' => $key, 'label' => $d['label']])->values(),
            'colors' => collect(config('emails.colors'))->map(fn (string $label, string $hex) => ['hex' => $hex, 'label' => $label])->values(),
            'icons' => collect(config('emails.icons'))->map(fn (string $label, string $key) => ['key' => $key, 'label' => $label])->values(),
            'fonts' => collect(config('emails.fonts'))->map(fn (string $css, string $key) => ['key' => $key, 'label' => $key === 'system' ? 'Standard' : $key, 'css' => $css])->values(),
        ]);
    }

    /** GET /admin/emails/{email}/templates: with their pictures; the one in use first. */
    public function templates(string $email): JsonResponse
    {
        return $this->ok(EmailTemplate::query()->where('email', $email)->orderByDesc('active')->orderBy('id')->get()
            ->map(fn (EmailTemplate $t) => $this->describe($t) + $this->picture($t)));
    }

    /** GET /admin/email-templates/{template} */
    public function show(EmailTemplate $template): JsonResponse
    {
        return $this->ok($this->describe($template));
    }

    /** POST /admin/emails/{email}/templates */
    public function store(EmailTemplateRequest $request): JsonResponse
    {
        if (EmailTemplate::query()->where('email', $request->email())->count() >= self::MAX_TEMPLATES) {
            throw new ApiException(409, 'This email has '.self::MAX_TEMPLATES.' templates. Delete one first.', 'too_many_templates');
        }
        $template = $request->template();
        $template->save();

        return $this->ok($this->describe($template), 201);
    }

    /** PUT /admin/email-templates/{template}: if it is in use, the next email already has the change. */
    public function update(EmailTemplateRequest $request, EmailTemplate $template): JsonResponse
    {
        $template->update($request->validated());

        return $this->ok($this->describe($template));
    }

    /** POST /admin/email-templates/{template}/use: from now on this email is sent with it. */
    public function use(EmailTemplate $template): JsonResponse
    {
        DB::transaction(function () use ($template): void {
            // Lock all of them, so two choices at the same moment can't both stay on.
            EmailTemplate::query()->where('email', $template->email)->orderBy('id')->lockForUpdate()->get(['id']);
            EmailTemplate::query()->where('email', $template->email)->whereKeyNot($template->id)->update(['active' => false]);
            $template->update(['active' => true]);
        });

        return $this->ok($this->describe($template));
    }

    /** DELETE /admin/email-templates/{template} */
    public function destroy(EmailTemplate $template): JsonResponse
    {
        // Checked and deleted in one step, in case it is being chosen right now.
        if (EmailTemplate::query()->whereKey($template->id)->where('active', false)->delete() === 0) {
            throw new ApiException(409, 'This template is in use. Choose another one first.', 'template_in_use');
        }

        return response()->json(null, 204);
    }

    /** POST /admin/emails/{email}/preview: how the text in the editor will look. */
    public function preview(EmailTemplateRequest $request): JsonResponse
    {
        return $this->ok($this->builder->preview($request->template()));
    }

    /** POST /admin/emails/{email}/test: sends it, with made-up values, to the signed-in admin only. */
    public function test(EmailTemplateRequest $request): JsonResponse
    {
        try {
            Notification::route('mail', $request->user()->email)->notifyNow(new TemplateTestNotification($request->template()));
        } catch (Throwable $e) {
            Log::error('Test email failed', ['email' => $request->email(), 'error' => $e->getMessage()]);
            throw new ApiException(503, "We couldn't send the email right now. Please try again in a minute.", 'mail_failed');
        }

        return $this->ok(['sentTo' => $request->user()->email]);
    }

    /** POST /admin/emails/files: a picture (kind=image) for the text or logo, or a PDF (kind=pdf) to attach. */
    public function upload(Request $request, EmailFileStore $files): JsonResponse
    {
        $pdf = $request->validate(['kind' => ['required', Rule::in([EmailFile::IMAGE, EmailFile::PDF])]])['kind'] === EmailFile::PDF;
        $request->validate(['file' => ['bail', 'required', 'file', 'max:5120', ...($pdf ? ['mimes:pdf'] : ['image', 'mimes:jpg,jpeg,png,webp', 'dimensions:max_width=6000,max_height=6000'])]], [
            'file.max' => 'The file must be 5 MB or smaller.',
            'file.dimensions' => 'The picture is too big. Use at most 6000 x 6000 pixels.',
            'file.*' => $pdf ? 'Use a PDF file.' : 'Use a JPG, PNG or WebP picture.',
        ]);

        return $this->ok(($pdf ? $files->pdf($request->file('file')) : $files->image($request->file('file')))->describe(), 201);
    }

    /** PUT /admin/emails/logo: the same logo in every template of every email. */
    public function logo(Request $request): JsonResponse
    {
        $logo = $request->validate(EmailTemplateRequest::logoRules());

        return $this->ok(['changed' => EmailTemplate::query()->update(['logo' => json_encode($logo)])]);
    }

    /** @return array<string, mixed> */
    private function describe(EmailTemplate $t): array
    {
        $files = EmailFile::query()->findMany($t->fileIds())->keyBy('id');
        $urls = $files->map(fn (EmailFile $f) => $f->url())->all();
        $logo = $t->logoSettings();
        $logoFile = $files->get($logo['file']);

        return [
            ...$t->only('id', 'email', 'name', 'design', 'color', 'icon', 'font', 'subject'),
            'heading' => RichText::withUrls($t->heading, $urls),
            'body' => RichText::withUrls($t->body, $urls),
            'note' => $t->note ? RichText::withUrls($t->note, $urls) : null,
            'button' => $t->button ?? '',
            'logo' => ['file' => $logoFile?->describe()] + $logo,
            'attachments' => collect($t->attachments)->map(fn (int $id) => $files->get($id)?->describe())->filter()->values(),
            'active' => (bool) $t->active,
        ];
    }

    /** @return array{html: string} */
    private function picture(EmailTemplate $t): array
    {
        return ['html' => $this->builder->preview($t)['html']];
    }
}
