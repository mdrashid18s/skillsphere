<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\EmailOtpNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MailBrandingTest extends TestCase
{
    use RefreshDatabase;

    public function test_sent_emails_carry_the_logo_as_an_inline_image(): void
    {
        config(['mail.default' => 'array', 'queue.default' => 'sync']);

        User::factory()->create()->notify(new EmailOtpNotification('123456', 10));

        $sent = app('mailer')->getSymfonyTransport()->messages()->first()->getOriginalMessage();
        $logo = collect($sent->getAttachments())->first(fn ($part) => $part->getFilename() === 'skillsphere-logo');

        $this->assertStringContainsString('src="cid:skillsphere-logo"', $sent->getHtmlBody());
        $this->assertNotNull($logo);
        $this->assertSame('image/png', $logo->getMediaType().'/'.$logo->getMediaSubtype());
    }
}
