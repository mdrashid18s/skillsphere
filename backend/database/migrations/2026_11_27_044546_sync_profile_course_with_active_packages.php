<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * One-time fix: every student's profile course follows the packages they have, so the dashboard,
 * test page and PYQs show the course they paid for (new packages do this on activation).
 * Oldest first, so the newest package wins when a student has several of one kind.
 */
return new class extends Migration
{
    public function up(): void
    {
        $subs = DB::table('subscriptions')->where('status', 'active')->orderBy('id')
            ->get(['user_id', 'class_id', 'entrance_exam_id']);

        foreach ($subs as $s) {
            $value = $s->class_id
                ? ['current_class' => DB::table('classes')->where('id', $s->class_id)->value('level')]
                : ['target_exam' => DB::table('entrance_exams')->where('id', $s->entrance_exam_id)->value('short_name')];
            if (reset($value) === null) {
                continue;
            }

            if (DB::table('profiles')->where('user_id', $s->user_id)->exists()) {
                DB::table('profiles')->where('user_id', $s->user_id)->update($value + ['updated_at' => now()]);
            } else {
                DB::table('profiles')->insert(['user_id' => $s->user_id, 'created_at' => now(), 'updated_at' => now()] + $value);
            }
        }
    }

    /** Data fix only: nothing to undo. */
    public function down(): void {}
};
