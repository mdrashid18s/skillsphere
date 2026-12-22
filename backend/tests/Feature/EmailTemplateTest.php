<?php

namespace Tests\Feature;

use App\Models\ContactMessage;
use App\Models\EmailFile;
use App\Models\EmailTemplate;
use App\Models\StaffRole;
use App\Models\User;
use App\Notifications\ContactMessageReceived;
use App\Notifications\EmailOtpNotification;
use App\Notifications\StreakReminderNotification;
use App\Notifications\TemplateTestNotification;
use App\Notifications\WeeklyDigestNotification;
use App\Services\Authentication\OtpService;
use App\Services\Email\EmailBuilder;
use App\Services\Email\EmailFileStore;
use App\Services\Email\Palette;
use App\Services\Email\RichText;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\Mime\Email;
use Tests\TestCase;

class EmailTemplateTest extends TestCase
{
    use RefreshDatabase;

    private const EMAILS = 9;

    /** @return array<string, mixed> */
    private function form(array $changes = []): array
    {
        $form = $changes + ['name' => 'Festival', 'design' => 'soft', 'color' => '#C2410C', 'icon' => 'gift', 'font' => 'system', 'logo' => EmailTemplate::LOGO, 'subject' => 'Your code, {name}', 'heading' => 'Hello {name}', 'body' => "First **part**.\n\nSecond part.", 'note' => 'Works for {minutes} minutes.', 'attachments' => []];
        foreach (['heading', 'body', 'note'] as $text) {
            $form[$text] = is_string($form[$text]) ? RichText::fromText($form[$text]) : $form[$text];
        }

        return $form;
    }

    private function admin(): User
    {
        $admin = User::factory()->superAdmin()->create(['email' => 'owner@example.com']);
        $this->actingAs($admin);

        return $admin;
    }

    private function otp(string $name = 'Asha Patil', string $purpose = OtpService::VERIFY): string
    {
        return (string) (new EmailOtpNotification('482913', 10, $purpose))->toMail((object) ['name' => $name])->render();
    }

    /** @return Email the one email that was sent */
    private function sent(): mixed
    {
        return Mail::mailer()->getSymfonyTransport()->messages()->sole()->getOriginalMessage();
    }

    public function test_only_people_with_access_get_in(): void
    {
        $this->getJson('/api/v1/admin/emails')->assertStatus(401);
        $this->actingAs(User::factory()->create());
        $this->getJson('/api/v1/admin/emails')->assertStatus(403);
        $this->postJson('/api/v1/admin/emails/verify_code/templates', $this->form())->assertStatus(403);
        $this->postJson('/api/v1/admin/emails/verify_code/test', $this->form())->assertStatus(403);
        $this->deleteJson('/api/v1/admin/email-templates/1')->assertStatus(403);

        // A team member who may only look sees the templates, and can't change them.
        StaffRole::query()->create(['key' => 'mail_reader', 'name' => 'Mail reader', 'access' => ['emails' => ['view']]]);
        $this->actingAs(User::factory()->create(['role' => 'mail_reader']));
        $this->getJson('/api/v1/admin/emails')->assertOk();
        $id = EmailTemplate::query()->where('active', false)->value('id');
        $this->getJson("/api/v1/admin/email-templates/{$id}")->assertOk();
        $this->postJson('/api/v1/admin/emails/verify_code/templates', $this->form())->assertStatus(403);
        $this->postJson("/api/v1/admin/email-templates/{$id}/use")->assertStatus(403);
        $this->deleteJson("/api/v1/admin/email-templates/{$id}")->assertStatus(403);
    }

    public function test_every_email_starts_with_a_template_in_every_design(): void
    {
        $this->admin();
        $response = $this->getJson('/api/v1/admin/emails')->assertOk()->assertJsonCount(self::EMAILS, 'data.emails')->assertJsonCount(4, 'data.designs')
            ->assertJsonPath('data.emails.0.inUse', ['name' => 'Bold', 'color' => '#3E55C8', 'icon' => 'mail-check']);
        // No two emails look the same.
        foreach (['color', 'icon'] as $part) {
            $this->assertCount(self::EMAILS, array_unique(array_column(array_column($response->json('data.emails'), 'inUse'), $part)));
        }
        foreach ($response->json('data.emails') as $email) {
            $templates = $this->getJson("/api/v1/admin/emails/{$email['key']}/templates")->assertOk()->assertJsonCount(4, 'data')->json('data');
            $this->assertSame([true, false, false, false], array_column($templates, 'active'));
            foreach ($templates as $t) {
                // Every placeholder of the starting texts exists, and each design draws the email completely.
                $this->assertSame([], EmailBuilder::unknownPlaceholders($email['key'], $t['subject'].RichText::plain($t['heading']).RichText::plain($t['body']).RichText::plain($t['note'])));
                $this->assertStringContainsString('</html>', $t['html']);
                $this->assertStringContainsString('SkillSphere', $t['html']);
                $this->assertStringContainsString('data:image/png;base64,', $t['html']);
                $this->assertSame($email['hasCode'], str_contains($t['html'], '482913'));
                $this->assertSame($email['hasButton'], $t['button'] !== '' && str_contains($t['html'], '>'.$t['button'].'</a>'));
                $this->assertDoesNotMatchRegularExpression('/\{\w+\}|\*\*/', strip_tags((string) preg_replace('~<style>.*?</style>~s', '', $t['html'])));
            }
        }
        $this->getJson('/api/v1/admin/emails/other/templates')->assertStatus(404);
    }

    public function test_a_template_is_added_chosen_changed_and_deleted(): void
    {
        $this->admin();
        $id = $this->postJson('/api/v1/admin/emails/verify_code/templates', $this->form(['subject' => '  Your   code, {name} ', 'button' => 'Ignored']))
            ->assertStatus(201)->assertJsonPath('data.active', false)->assertJsonPath('data.subject', 'Your code, {name}')->assertJsonPath('data.button', '')->json('data.id');
        $this->assertStringContainsString('Verify your email', $this->otp()); // not in use yet

        $this->postJson("/api/v1/admin/email-templates/{$id}/use")->assertOk()->assertJsonPath('data.active', true);
        $this->assertSame(1, EmailTemplate::query()->where('email', 'verify_code')->where('active', true)->count());
        $this->assertSame(self::EMAILS, EmailTemplate::query()->where('active', true)->count()); // the other emails keep theirs
        $mail = (new EmailOtpNotification('482913', 10))->toMail((object) ['name' => 'Asha Patil']);
        $this->assertSame('Your code, Asha', $mail->subject);
        $html = (string) $mail->render();
        foreach (['Hello Asha', 'First <strong>part</strong>.', 'Works for 10 minutes.', '482913', '#C2410C'] as $part) {
            $this->assertStringContainsString($part, $html);
        }
        $this->assertStringContainsString('Set a new password', $this->otp(purpose: OtpService::RESET));

        $this->putJson("/api/v1/admin/email-templates/{$id}", $this->form(['heading' => 'Changed']))->assertOk()->assertJsonPath('data.active', true);
        $this->assertStringContainsString('Changed', $this->otp());
        $this->deleteJson("/api/v1/admin/email-templates/{$id}")->assertStatus(409)->assertJsonPath('code', 'template_in_use');
        $other = EmailTemplate::query()->where('email', 'verify_code')->where('active', false)->value('id');
        $this->postJson("/api/v1/admin/email-templates/{$other}/use")->assertOk();
        $this->deleteJson("/api/v1/admin/email-templates/{$id}")->assertNoContent();
        $this->getJson("/api/v1/admin/email-templates/{$id}")->assertStatus(404);
    }

    public function test_wrong_texts_are_refused(): void
    {
        $this->admin();
        $url = '/api/v1/admin/emails/verify_code/templates';
        $this->postJson($url, [])->assertStatus(422)->assertJsonValidationErrors(['name', 'design', 'color', 'subject', 'heading', 'body']);
        $this->postJson($url, $this->form(['design' => '../text', 'color' => 'red', 'font' => 'Wingdings', 'icon' => '../logo', 'body' => '', 'subject' => str_repeat('a', 151), 'heading' => str_repeat('a', 121), 'logo' => ['file' => 9, 'size' => 900, 'align' => 'up', 'name' => 'x'], 'attachments' => [9]]))
            ->assertStatus(422)->assertJsonValidationErrors(['design', 'color', 'icon', 'font', 'body', 'subject', 'heading', 'logo.file', 'logo.size', 'logo.align', 'logo.name', 'attachments.0']);
        $error = $this->postJson($url, $this->form(['body' => 'Hi {nmae}']))->assertStatus(422)->assertJsonValidationErrors('body')->json('errors.body.0');
        $this->assertSame('{nmae} does not work in this email. Use: {name}, {minutes}.', $error);
        // An email with a link needs words for its button.
        $this->postJson('/api/v1/admin/emails/test_result/templates', $this->form(['subject' => 'Result', 'heading' => 'Hi {name}', 'body' => 'You scored {score}', 'note' => null, 'button' => ' ']))->assertStatus(422)->assertJsonValidationErrors('button');
        $this->assertSame(self::EMAILS * 4, EmailTemplate::query()->count());
    }

    public function test_the_code_is_sent_whatever_the_template_says_and_without_a_template(): void
    {
        EmailTemplate::query()->where('email', 'verify_code')->update(['design' => 'gone', 'color' => 'gone', 'icon' => 'gone', 'font' => 'gone', 'body' => json_encode(RichText::fromText('Hi')), 'note' => null, 'logo' => json_encode(['file' => 99]), 'attachments' => '[98]']);
        $this->assertStringContainsString('482913', $this->otp());
        EmailTemplate::query()->delete();
        $this->assertStringContainsString('482913', $this->otp());
        $this->assertStringContainsString('Verify your email', $this->otp());
    }

    public function test_what_people_type_is_never_markup_or_a_placeholder(): void
    {
        $message = ContactMessage::query()->create(['name' => 'Ravi Kumar', 'email' => 'ravi@example.com', 'phone' => '9876543210', 'topic' => 'payment', 'message' => "**Bold** {name} <img src=x>\nSecond line"]);
        (new ContactMessageReceived($message))->toMail((object) [])->render();
        Notification::route('mail', 'owner@example.com')->notifyNow(new ContactMessageReceived($message));

        $sent = $this->sent();
        $this->assertSame('New message: Payment or package (Ravi Kumar)', $sent->getSubject());
        $this->assertSame('ravi@example.com', $sent->getReplyTo()[0]->getAddress());
        $html = $sent->getHtmlBody();
        $this->assertStringContainsString('**Bold** {name} &lt;img src=x&gt;<br>', $html);
        $this->assertStringNotContainsString('<img src=x>', $html);
        $this->assertStringContainsString('+91 98765 43210', $html);
        $this->assertStringContainsString('/dashboard/messages', $html);
        $this->assertStringContainsString('Second line', $sent->getTextBody());
        $this->assertEqualsCanonicalizing(['skillsphere-logo', 'mail-icon-message-circle-question-light'], array_map(fn ($a) => $a->getFilename(), $sent->getAttachments()));
        $this->assertStringContainsString('&lt;b&gt;Asha&lt;/b&gt;', $this->otp('<b>Asha</b>'));
    }

    public function test_student_emails_use_their_templates(): void
    {
        $student = User::factory()->create(['name' => 'Asha Patil']);
        $digest = fn (array $week) => (string) (new WeeklyDigestNotification($week + ['avgPercent' => 72.5, 'accuracy' => 70, 'overall' => 68.0, 'overallChange' => 2.5, 'weak' => ['Optics']]))->toMail($student)->render();
        $html = $digest(['tests' => 3]);
        foreach (['Your week in numbers', '3 tests', '72.5%', '68% (+2.5 points this week)', 'Optics', '/dashboard'] as $part) {
            $this->assertStringContainsString($part, $html);
        }
        $this->assertStringContainsString('We missed you this week', $digest(['tests' => 0]));

        $streak = (string) (new StreakReminderNotification(5, 6))->toMail($student)->render();
        $this->assertStringContainsString('<strong>5-day</strong><strong> practice streak</strong>', $streak);
        $this->assertStringContainsString('about 6 hours', $streak);
        $this->assertStringContainsString('/test/start', $streak);
    }

    public function test_preview_and_test_email(): void
    {
        $this->admin();
        $form = $this->form(['name' => null]);
        $this->postJson('/api/v1/admin/emails/verify_code/preview', $form)->assertOk()->assertJsonPath('data.subject', 'Your code, Asha');
        $this->postJson('/api/v1/admin/emails/verify_code/preview', ['body' => null] + $form)->assertStatus(422);

        Notification::fake();
        $this->postJson('/api/v1/admin/emails/verify_code/test', $form + ['to' => 'someone@example.com'])->assertOk()->assertJsonPath('data.sentTo', 'owner@example.com');
        Notification::assertSentOnDemand(TemplateTestNotification::class, fn ($n, $c, $to) => $to->routes['mail'] === 'owner@example.com' && $n->toMail((object) [])->subject === '[Test] Your code, Asha');
        $this->assertSame(self::EMAILS * 4, EmailTemplate::query()->count());
    }

    public function test_formatting_is_kept_and_everything_else_is_dropped(): void
    {
        $this->admin();
        $text = fn (string $text, array ...$marks) => ['type' => 'text', 'text' => $text] + ($marks ? ['marks' => $marks] : []);
        $style = fn (array $attrs) => ['type' => 'textStyle', 'attrs' => $attrs];
        $cell = fn (string $type, string $words) => ['type' => $type, 'attrs' => ['colspan' => 1, 'rowspan' => 1, 'style' => 'x'], 'content' => [['type' => 'paragraph', 'content' => [$text($words)]]]];
        $body = ['type' => 'doc', 'content' => [
            ['type' => 'paragraph', 'attrs' => ['textAlign' => 'right', 'lineHeight' => '2', 'onclick' => 'x'], 'content' => [
                $text('Big ', $style(['fontFamily' => 'Georgia', 'fontSize' => '24', 'color' => '#c2410c', 'backgroundColor' => '#FFFF00'])),
                $text('bad', $style(['fontFamily' => 'x;}', 'fontSize' => '999', 'color' => 'red; x: y', 'backgroundColor' => 'url(x)'])),
                $text(' <script>alert(1)</script>', ['type' => 'bold'], ['type' => 'italic'], ['type' => 'underline'], ['type' => 'strike'], ['type' => 'blink']),
                $text('site', ['type' => 'link', 'attrs' => ['href' => 'https://example.com/?a=1&b=2']]),
                $text('trap', ['type' => 'link', 'attrs' => ['href' => 'javascript:alert(1)']]),
                ['type' => 'field', 'attrs' => ['word' => 'name']],
            ]],
            ['type' => 'script', 'content' => [$text('gone')]],
            ['type' => 'heading', 'attrs' => ['level' => 2], 'content' => [$text('Part two')]],
            ['type' => 'orderedList', 'attrs' => ['start' => 3], 'content' => [['type' => 'listItem', 'content' => [['type' => 'paragraph', 'content' => [$text('Third')]]]]]],
            ['type' => 'bulletList', 'content' => []],
            ['type' => 'table', 'content' => [['type' => 'tableRow', 'content' => [$cell('tableHeader', 'Stream'), $cell('tableCell', 'Science')]]]],
            ['type' => 'horizontalRule'],
        ]];
        $id = $this->postJson('/api/v1/admin/emails/verify_code/templates', $this->form(['body' => $body, 'font' => 'Verdana']))->assertStatus(201)->json('data.id');
        $this->postJson("/api/v1/admin/email-templates/{$id}/use")->assertOk();

        $saved = EmailTemplate::query()->find($id)->body;
        $this->assertSame(['paragraph', 'heading', 'orderedList', 'table', 'horizontalRule'], array_column($saved['content'], 'type'));
        $this->assertSame('Big ', $saved['content'][0]['content'][0]['text']); // the space at the end is kept
        $html = $this->otp();
        foreach ([
            'line-height: 2; color: #3A4458; text-align: right;',
            '<span style="font-family: Georgia, &#039;Times New Roman&#039;, serif; font-size: 24px; color: #C2410C; background-color: #FFFF00;">Big </span>bad',
            '<s><u><em><strong> &lt;script&gt;alert(1)&lt;/script&gt;</strong></em></u></s>',
            '<a href="https://example.com/?a=1&amp;b=2" target="_blank"', 'trapAsha</p>', 'Part two</h2>', '<ol start="3"', '>Stream</p></th>', '>Science</p></td>', 'font-family: Verdana, Geneva, sans-serif;',
        ] as $part) {
            $this->assertStringContainsString($part, $html);
        }
        foreach (['<script', 'javascript:', 'onclick', 'gone', '999', 'url('] as $part) {
            $this->assertStringNotContainsString($part, $html);
        }
        $plain = (string) view('mail.text', (new EmailOtpNotification('482913', 10))->toMail((object) ['name' => 'Asha Patil'])->viewData);
        $this->assertStringContainsString("Part two\n\n3. Third\n\nStream | Science", $plain);
    }

    public function test_pictures_logo_and_pdf_go_with_the_email(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->admin();
        $upload = fn (string $kind, UploadedFile $file) => $this->post('/api/v1/admin/emails/files', ['kind' => $kind, 'file' => $file], ['Accept' => 'application/json']);
        $picture = $upload('image', UploadedFile::fake()->image('Class photo.jpg', 2200, 1100))->assertStatus(201)->assertJsonPath('data.width', 1100)->assertJsonPath('data.height', 550)->json('data');
        $logo = $upload('image', UploadedFile::fake()->image('logo.png', 300, 100))->assertStatus(201)->assertJsonPath('data.name', 'logo.png')->json('data');
        $pdf = $upload('pdf', UploadedFile::fake()->createWithContent('Fees: 2026.PDF', "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"))->assertStatus(201)->assertJsonPath('data.name', 'Fees 2026.pdf')->assertJsonPath('data.url', null)->json('data');
        $upload('pdf', UploadedFile::fake()->image('photo.pdf'))->assertStatus(422)->assertJsonPath('message', 'Use a PDF file.');
        $upload('image', UploadedFile::fake()->createWithContent('x.jpg', '<?php echo 1;'))->assertStatus(422);
        $upload('image', UploadedFile::fake()->createWithContent('x.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'))->assertStatus(422);

        $body = RichText::fromText('Hello');
        $body['content'][] = ['type' => 'image', 'attrs' => ['file' => $picture['id'], 'width' => 50, 'align' => 'center', 'src' => 'https://evil.example/x.png']];
        $form = $this->form(['body' => $body, 'logo' => ['file' => $logo['id'], 'size' => 60, 'align' => 'right', 'name' => false], 'attachments' => [$pdf['id']]]);
        // A PDF is not a picture and a picture is not a PDF.
        $this->postJson('/api/v1/admin/emails/verify_code/templates', ['logo' => ['file' => $pdf['id']] + $form['logo'], 'attachments' => [$logo['id']]] + $form)->assertStatus(422)->assertJsonValidationErrors(['logo.file', 'attachments.0']);
        $template = $this->postJson('/api/v1/admin/emails/verify_code/templates', $form)->assertStatus(201)->assertJsonPath('data.logo.file.id', $logo['id'])->assertJsonPath('data.attachments.0.name', 'Fees 2026.pdf')->assertJsonPath('data.body.content.1.attrs.src', $picture['url'])->json('data');
        $this->postJson("/api/v1/admin/email-templates/{$template['id']}/use")->assertOk();
        $this->assertStringContainsString('src="'.$picture['url'].'"', $this->postJson('/api/v1/admin/emails/verify_code/preview', $form)->assertOk()->json('data.html'));

        $send = function () {
            Mail::mailer()->getSymfonyTransport()->flush();
            Notification::route('mail', 'asha@example.com')->notifyNow(new EmailOtpNotification('482913', 10));

            return $this->sent();
        };
        $sent = $send();
        $this->assertStringContainsString('width="260"', $sent->getHtmlBody());
        $this->assertStringContainsString('width="180" height="60"', $sent->getHtmlBody());
        $this->assertStringNotContainsString('evil.example', $sent->getHtmlBody());
        $this->assertEqualsCanonicalizing(['Fees 2026.pdf', "email-file-{$picture['id']}", "email-file-{$logo['id']}", 'mail-icon-gift-light'], array_map(fn ($a) => $a->getFilename(), $sent->getAttachments()));

        // Unused files go after a week. What a template uses stays.
        EmailFile::query()->update(['created_at' => now()->subDays(8)]);
        $this->assertSame(0, app(EmailFileStore::class)->prune());
        // The email still goes out when the files are lost.
        foreach (EmailFile::query()->get() as $file) {
            $file->disk()->delete($file->path);
        }
        $this->assertStringContainsString('482913', $send()->getHtmlBody());
        EmailTemplate::query()->whereKey($template['id'])->delete();
        $this->assertSame(3, app(EmailFileStore::class)->prune());
        $this->assertSame(0, EmailFile::query()->count());
    }

    public function test_any_colour_stays_readable(): void
    {
        $this->admin();
        foreach (array_keys(config('emails.icons')) as $icon) {
            $this->assertFileExists(resource_path("images/mail-icons/{$icon}-light.png"));
            $this->assertFileExists(resource_path("images/mail-icons/{$icon}-dark.png"));
        }
        $this->assertSame(['base' => '#FDE047', 'on' => '#18202F'], array_slice(Palette::of('#fde047'), 0, 2));
        $this->assertSame('#FFFFFF', Palette::of('#000000')['on']);
        foreach (['bold', 'clean', 'soft', 'dark'] as $design) {
            $html = $this->postJson('/api/v1/admin/emails/test_result/preview', $this->form(['design' => $design, 'color' => '#FDE047', 'subject' => 'Result', 'heading' => 'Hi {name}', 'body' => 'You scored {score}', 'note' => null, 'button' => 'Go']))->assertOk()->json('data.html');
            $this->assertStringContainsString('font-weight: 700; color: #18202F; text-decoration: none;">Go</a>', $html);
            $this->assertStringNotContainsString('cid:', $html);
        }
    }

    public function test_one_logo_for_every_template(): void
    {
        Storage::fake('public');
        $this->admin();
        $logo = $this->post('/api/v1/admin/emails/files', ['kind' => 'image', 'file' => UploadedFile::fake()->image('logo.png', 200, 100)], ['Accept' => 'application/json'])->json('data.id');
        $this->putJson('/api/v1/admin/emails/logo', ['file' => 99, 'size' => null, 'align' => null, 'name' => true])->assertStatus(422);
        $this->putJson('/api/v1/admin/emails/logo', ['file' => $logo, 'size' => 50, 'align' => null, 'name' => false])->assertOk()->assertJsonPath('data.changed', self::EMAILS * 4);
        $this->assertStringContainsString("src=\"cid:email-file-{$logo}\" width=\"100\" height=\"50\"", $this->otp());
        $this->assertStringContainsString("src=\"cid:email-file-{$logo}\"", $this->otp(purpose: OtpService::RESET));
        $this->actingAs(User::factory()->create());
        $this->putJson('/api/v1/admin/emails/logo', [])->assertStatus(403);
        $this->postJson('/api/v1/admin/emails/files', [])->assertStatus(403);
    }
}
