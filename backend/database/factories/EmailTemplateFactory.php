<?php

namespace Database\Factories;

use App\Models\EmailTemplate;
use App\Services\Email\RichText;
use Illuminate\Database\Eloquent\Factories\Factory;

/** A template for the sign-up code email, not in use. @extends Factory<EmailTemplate> */
class EmailTemplateFactory extends Factory
{
    protected $model = EmailTemplate::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'email' => 'verify_code',
            'name' => fake()->words(2, true),
            'design' => 'clean',
            'color' => '#3E55C8',
            'icon' => 'mail-check',
            'font' => 'system',
            'logo' => EmailTemplate::LOGO,
            'subject' => 'Your code, {name}',
            'heading' => RichText::fromText('Hello {name}'),
            'body' => RichText::fromText('Use this code:'),
            'note' => RichText::fromText('It works for {minutes} minutes.'),
            'button' => null,
            'attachments' => [],
            'active' => false,
        ];
    }

    /** The one this email is sent with. */
    public function active(): static
    {
        return $this->state(['active' => true]);
    }
}
