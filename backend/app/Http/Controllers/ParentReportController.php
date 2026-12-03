<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Http\Requests\SignupRules;
use App\Models\Profile;
use App\Models\User;
use App\Notifications\ParentReportNotification;
use App\Services\Scoring\ParentReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Parent reports, for the super admin only (Students → a student). Shows the student, their parent
 * (name, WhatsApp number, email) and every child of that parent (students with the same parent
 * number, or the same parent email when there is no number), each with the progress report the
 * admin turns into a PDF and shares on WhatsApp. Students never see this.
 */
class ParentReportController extends Controller
{
    /** Where the PDFs sent to parents are kept (private disk), and for how long the link works. */
    public const PDF_DIR = 'parent-reports';

    public const PDF_DAYS = 7;

    public function __construct(private readonly ParentReportService $reports) {}

    /**
     * POST /admin/students/{student}/parent-report/pdf (multipart: pdf, preview?) — keeps the PDF the
     * admin made (and a picture of the report's top, for the WhatsApp link preview), emails the PDF to
     * the parent when there is a parent email, and returns the link for the WhatsApp message (a WhatsApp
     * chat link can't carry a file). The link holds a random id, so it can't be guessed, and stops
     * working after PDF_DAYS.
     */
    public function storePdf(Request $request, User $student): JsonResponse
    {
        abort_unless($student->role === User::ROLE_STUDENT, 404);
        $request->validate([
            'pdf' => ['required', 'file', 'mimes:pdf', 'max:10240'],
            'preview' => ['nullable', 'file', 'mimes:jpg,jpeg,png', 'max:2048'],
        ], ['pdf.required' => 'The report PDF did not arrive. Close the student and open them again.', 'pdf.file' => 'The report PDF did not arrive. Close the student and open them again.', 'pdf.mimes' => 'The report must be a PDF.', 'pdf.max' => 'The PDF is too large (10 MB at most).']);

        $student->loadMissing('profile');
        $id = (string) Str::uuid();
        $disk = Storage::disk('local');
        $request->file('pdf')->storeAs(self::PDF_DIR, "{$id}.pdf", 'local');
        if ($request->hasFile('preview')) {
            $request->file('preview')->storeAs(self::PDF_DIR, "{$id}.jpg", 'local');
        }
        $name = (Str::slug($student->name) ?: 'student').'-progress-report.pdf';
        $disk->put(self::PDF_DIR."/{$id}.json", json_encode(['student' => $student->name, 'pdfName' => $name]));
        $page = route('parent-report.page', ['file' => $id]);

        // The same report by email, with the PDF attached (queued, so WhatsApp opens straight away).
        $email = $student->profile?->parent_email;
        if ($email) {
            Notification::route('mail', $email)->notify(new ParentReportNotification(
                $student->name,
                $student->profile?->parent_name,
                $this->reports->week($student),
                $disk->path(self::PDF_DIR."/{$id}.pdf"),
                $name,
                $page,
            ));
        }

        return $this->ok([
            'url' => $page,
            'pdfUrl' => route('parent-report.pdf', ['file' => $id, 'name' => $name]),
            'emailedTo' => $email,
            'expiresAt' => now()->addDays(self::PDF_DAYS)->toIso8601String(),
        ], 201);
    }

    /** GET /public/parent-report/{file}/{name} — the PDF itself. */
    public function pdf(string $file, string $name): StreamedResponse
    {
        $path = $this->liveFile($file, 'pdf');

        return Storage::disk('local')->response($path, $name, ['Content-Type' => 'application/pdf', 'Cache-Control' => 'private, no-store', 'X-Robots-Tag' => 'noindex'], 'inline');
    }

    /**
     * GET /report/{file} — the page the WhatsApp link opens: a picture of the report and a button for
     * the PDF. Its preview tags give the WhatsApp message a large report picture under the text.
     */
    public function page(string $file): Response
    {
        $disk = Storage::disk('local');
        $base = self::PDF_DIR."/{$file}";
        $live = Str::isUuid($file) && $disk->exists("{$base}.pdf") && $disk->lastModified("{$base}.pdf") >= now()->subDays(self::PDF_DAYS)->getTimestamp();
        $meta = $live ? (array) json_decode((string) $disk->get("{$base}.json"), true) : [];
        $first = ucfirst((string) strtok((string) ($meta['student'] ?? 'Student'), ' '));

        return response()->view('parent-report', [
            'live' => $live,
            'title' => "{$first}'s progress report",
            'pdfUrl' => $live ? route('parent-report.pdf', ['file' => $file, 'name' => $meta['pdfName'] ?? 'progress-report.pdf']) : null,
            'imageUrl' => $live && $disk->exists("{$base}.jpg") ? route('parent-report.preview', ['file' => $file]) : null,
            'expiresAt' => $live ? Carbon::createFromTimestamp($disk->lastModified("{$base}.pdf"))->addDays(self::PDF_DAYS) : null,
        ], $live ? 200 : 410)->header('X-Robots-Tag', 'noindex');
    }

    /** GET /report/{file}/preview.jpg — the report picture shown in the WhatsApp link preview. */
    public function preview(string $file): StreamedResponse
    {
        $path = $this->liveFile($file, 'jpg');

        return Storage::disk('local')->response($path, 'report.jpg', ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'public, max-age=86400']);
    }

    /** Path of a stored report file, or 404 / 410 when it is unknown or older than PDF_DAYS. */
    private function liveFile(string $file, string $ext): string
    {
        $disk = Storage::disk('local');
        $path = self::PDF_DIR."/{$file}.{$ext}";
        abort_unless(Str::isUuid($file) && $disk->exists($path), 404, 'This report is no longer available.');
        abort_if($disk->lastModified($path) < now()->subDays(self::PDF_DAYS)->getTimestamp(), 410, 'This report link has expired. Ask the school for a new one.');

        return $path;
    }

    /** GET /admin/students/{student}/parent-report */
    public function show(User $student): JsonResponse
    {
        abort_unless($student->role === User::ROLE_STUDENT, 404);

        return $this->ok($this->present($student));
    }

    /** PUT /admin/students/{student}/parent { parentName?, parentMobile?, parentEmail? } — the admin adds or corrects the parent. */
    public function update(Request $request, User $student): JsonResponse
    {
        abort_unless($student->role === User::ROLE_STUDENT, 404);
        $request->merge([
            'parentName' => $request->filled('parentName') ? preg_replace('/\s+/u', ' ', trim((string) $request->input('parentName'))) : null,
            'parentMobile' => SignupRules::cleanMobile($request->input('parentMobile')),
            'parentEmail' => SignupRules::cleanEmail($request->input('parentEmail')),
        ]);
        $v = $request->validate([
            'parentName' => ['nullable', 'string', 'max:120', 'regex:'.SignupRules::NAME],
            'parentMobile' => ['nullable', 'regex:'.SignupRules::MOBILE],
            'parentEmail' => ['nullable', 'email:rfc', 'max:255', 'regex:'.SignupRules::EMAIL],
        ], SignupRules::messagesFor(['parentName' => 'name', 'parentMobile' => 'mobile', 'parentEmail' => 'email']));
        if ($v['parentMobile'] && $v['parentMobile'] === $student->mobile) {
            throw new ApiException(422, 'That is the student’s own number.', 'validation_failed', ['parentMobile' => ['That is the student’s own number.']]);
        }

        $student->profile()->firstOrCreate([])->forceFill([
            'parent_name' => $v['parentName'],
            'parent_mobile' => $v['parentMobile'],
            'parent_email' => $v['parentEmail'],
        ])->save();

        return $this->ok($this->present($student->fresh('profile')));
    }

    /** @return array<string, mixed> */
    private function present(User $student): array
    {
        $student->loadMissing('profile');
        $p = $student->profile;

        return [
            'student' => [
                'id' => (string) $student->id,
                'name' => $student->name,
                'email' => $student->email,
                'mobile' => $student->mobile,
                'class' => $p?->current_class ? 'Class '.$p->current_class : null,
                'board' => $p?->board,
                'targetExam' => $p?->target_exam,
                'city' => $p?->city,
                'dateOfBirth' => $p?->date_of_birth?->toDateString(),
                'status' => $student->status,
                'verified' => $student->isVerified(),
                'joinedAt' => $student->created_at->toIso8601String(),
            ],
            'parent' => [
                'name' => $p?->parent_name,
                'mobile' => $p?->parent_mobile,
                'email' => $p?->parent_email,
            ],
            'children' => $this->children($student)->map(fn (User $child) => [
                'id' => (string) $child->id,
                'name' => $child->name,
                'report' => $this->reports->report($child),
            ])->values()->all(),
        ];
    }

    /**
     * This student first, then the other students with the same parent: same parent number, or the
     * same parent email when no number is set.
     *
     * @return Collection<int, User>
     */
    private function children(User $student): Collection
    {
        $p = $student->profile;
        [$column, $value] = $p?->parent_mobile ? ['parent_mobile', $p->parent_mobile] : ['parent_email', $p?->parent_email];
        if (! $value) {
            return collect([$student]);
        }

        $siblings = User::query()->where('role', User::ROLE_STUDENT)->whereKeyNot($student->id)
            ->whereIn('id', Profile::query()->where($column, $value)->select('user_id'))
            ->orderBy('name')->get();

        return collect([$student])->concat($siblings);
    }
}
