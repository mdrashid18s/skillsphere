<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The Notes module is removed (students now get Announcements instead).
 *
 *  - Stops if another table still has a foreign key to notes (nothing is dropped then).
 *  - "notes" access comes off every staff role and every member's own access map.
 *  - Plans and students' packages no longer promise notes ("Chapter-wise notes" lines, "& notes" in descriptions).
 *  - In-app messages about new notes (they open a page that is gone) are deleted.
 *  - The notes table goes (its indexes and foreign keys with it).
 *
 * Uploaded note PDFs on the disk are not touched. Activity-log rows about notes are history and stay.
 */
return new class extends Migration
{
    /** A features line that promises notes, e.g. "Chapter-wise notes". */
    private const NOTES_LINE = '/\bnotes?\b/i';

    /** "… tests & notes", ", PCM notes", " and all subjects notes" inside a description. */
    private const NOTES_IN_TEXT = '/\s*(?:,|&|\+|\band\b)\s*(?:all subjects |chapter-wise |pcm )?notes\b/i';

    public function up(): void
    {
        if (Schema::hasTable('notes')) {
            $this->ensureNothingDependsOnNotes();
        }

        DB::transaction(function () {
            $this->removeNotesAccess();
            $this->removeNotesFromPackages();
            DB::table('notifications')->where('data', 'like', '%"kind":"notes"%')->delete();
        });

        Schema::dropIfExists('notes');
    }

    public function down(): void
    {
        if (Schema::hasTable('notes')) {
            return;
        }

        // The table comes back empty: removed notes, access and plan lines cannot be restored.
        Schema::create('notes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('class_id')->nullable()->constrained('classes')->cascadeOnDelete();
            $table->foreignId('entrance_exam_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('subject_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('topic_id')->nullable()->constrained()->nullOnDelete();
            $table->string('title', 160);
            $table->text('body')->nullable();
            $table->string('file_path')->nullable();
            $table->string('file_name')->nullable();
            $table->unsignedInteger('file_size')->nullable();
            $table->boolean('is_free')->default(false);
            $table->boolean('is_active')->default(true);
            $table->unsignedSmallInteger('display_order')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['class_id', 'is_active']);
            $table->index(['entrance_exam_id', 'is_active']);
        });
    }

    /** Refuse to drop notes while another table points at it (MySQL / MariaDB know; SQLite tests have none). */
    private function ensureNothingDependsOnNotes(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            return;
        }

        $dependants = DB::table('information_schema.KEY_COLUMN_USAGE')
            ->whereRaw('TABLE_SCHEMA = DATABASE()')
            ->where('REFERENCED_TABLE_NAME', 'notes')
            ->where('TABLE_NAME', '!=', 'notes')
            ->pluck('TABLE_NAME')
            ->unique()
            ->all();

        if ($dependants !== []) {
            throw new RuntimeException('Notes is still used by: '.implode(', ', $dependants).'. Nothing was changed.');
        }
    }

    private function removeNotesAccess(): void
    {
        DB::table('staff_roles')->orderBy('id')->get(['id', 'access'])->each(function (object $role) {
            $access = json_decode((string) $role->access, true);
            if (is_array($access) && array_key_exists('notes', $access)) {
                unset($access['notes']);
                DB::table('staff_roles')->where('id', $role->id)->update(['access' => json_encode($access)]);
            }
        });

        DB::table('users')->whereNotNull('permissions')->where('permissions', 'like', '%notes%')->orderBy('id')
            ->get(['id', 'permissions'])->each(function (object $user) {
                $access = json_decode((string) $user->permissions, true);
                if (is_array($access) && array_key_exists('notes', $access)) {
                    unset($access['notes']);
                    DB::table('users')->where('id', $user->id)->update(['permissions' => json_encode($access)]);
                }
            });
    }

    private function removeNotesFromPackages(): void
    {
        DB::table('plans')->orderBy('id')->get(['id', 'features', 'description'])->each(function (object $plan) {
            $changes = $this->withoutNotes($plan->features);
            $description = $plan->description === null ? null : trim((string) preg_replace(self::NOTES_IN_TEXT, '', (string) $plan->description));
            if ($description !== $plan->description) {
                $changes['description'] = $description;
            }
            if ($changes !== []) {
                DB::table('plans')->where('id', $plan->id)->update($changes);
            }
        });

        DB::table('subscriptions')->where('features', 'like', '%note%')->orderBy('id')->get(['id', 'features'])
            ->each(function (object $subscription) {
                if ($changes = $this->withoutNotes($subscription->features)) {
                    DB::table('subscriptions')->where('id', $subscription->id)->update($changes);
                }
            });
    }

    /** @return array{features?: string} the new features JSON when a notes line was taken out */
    private function withoutNotes(?string $json): array
    {
        $features = json_decode((string) $json, true);
        if (! is_array($features)) {
            return [];
        }
        $kept = array_values(array_filter($features, fn ($line) => ! is_string($line) || ! preg_match(self::NOTES_LINE, $line)));

        return count($kept) === count($features) ? [] : ['features' => json_encode($kept)];
    }
};
