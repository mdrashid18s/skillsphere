<?php

use App\Services\Email\RichText;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Pictures (logo, in the text) and PDFs to attach, uploaded in Settings → Email Templates.
        Schema::create('email_files', function (Blueprint $table) {
            $table->id();
            $table->string('kind', 10);
            $table->string('path');
            $table->string('name', 100);
            $table->unsignedInteger('size');
            $table->unsignedSmallInteger('width')->nullable();
            $table->unsignedSmallInteger('height')->nullable();
            $table->timestamps();
        });

        // The looks and wording of SkillSphere's emails. heading, body and note are formatted texts
        // (App\Services\Email\RichText, as JSON).
        Schema::create('email_templates', function (Blueprint $table) {
            $table->id();
            // A key of config('emails.types').
            $table->string('email', 40)->index();
            $table->string('name', 60);
            $table->string('design', 20);
            $table->string('color', 20);
            // A key of config('emails.icons'); null: no icon.
            $table->string('icon', 40)->nullable();
            $table->string('font', 30)->default('system');
            $table->json('logo')->nullable();
            $table->string('subject', 150);
            $table->mediumText('heading');
            $table->mediumText('body');
            $table->mediumText('note')->nullable();
            $table->string('button', 40)->nullable();
            $table->json('attachments')->nullable();
            // The one that is sent: at most one for each email.
            $table->boolean('active')->default(false);
            $table->timestamps();
        });

        // Ready-made ones: every email in every design, the email's own design in use.
        $rows = [];
        foreach (config('emails.types') as $email => $type) {
            foreach (config('emails.designs') as $design => $look) {
                $text = $type['text'];
                $rows[] = [
                    'email' => $email,
                    'name' => $look['label'],
                    'design' => $design,
                    'color' => $type['color'],
                    'icon' => $type['icon'],
                    'font' => 'system',
                    'subject' => $text['subject'],
                    'heading' => json_encode(RichText::fromText($text['heading']), JSON_THROW_ON_ERROR),
                    'body' => json_encode(RichText::fromText($text['body']), JSON_THROW_ON_ERROR),
                    'note' => $text['note'] === null ? null : json_encode(RichText::fromText($text['note']), JSON_THROW_ON_ERROR),
                    'button' => $text['button'],
                    'attachments' => '[]',
                    'active' => $design === $type['design'],
                    'created_at' => now(),
                    'updated_at' => now(),
                ];
            }
        }
        DB::table('email_templates')->insert($rows);
    }

    public function down(): void
    {
        Schema::dropIfExists('email_templates');
        Schema::dropIfExists('email_files');
    }
};
