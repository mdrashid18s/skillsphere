<?php

namespace App\Http\Controllers;

use App\Models\Announcement;
use App\Models\Coupon;
use App\Models\EntranceExam;
use App\Models\Payment;
use App\Models\Plan;
use App\Models\Question;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\SupportTicket;
use App\Models\Test;
use App\Models\TestAttempt;
use App\Models\Topic;
use App\Models\User;
use App\Services\Testing\ReviewAssigner;
use App\Support\IdCipher;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Global header search across pages, courses, tests, questions, students, messages and payments.
 * Public calls return catalog/plans; authenticated calls scope strictly by user role, RBAC permissions,
 * and ownership (e.g. a student's own attempts, or a reviewer's assigned queue).
 */
class SearchController extends Controller
{
    /** GET /api/v1/public/search?q= */
    public function publicIndex(Request $request): JsonResponse
    {
        $raw = trim((string) ($request->validate(['q' => ['nullable', 'string', 'max:80']])['q'] ?? ''));
        if (mb_strlen($raw) < 2) {
            return $this->ok(['items' => []]);
        }

        $tokens = $this->tokens($raw);
        $items = [];

        foreach ($this->whereTokens(SchoolClass::query()->where('is_active', true), $tokens, ['name'])->orderBy('level')->limit(5)->get(['name', 'slug']) as $c) {
            $items[] = ['group' => 'Classes & Exams', 'title' => $c->name, 'subtitle' => 'School class mock tests', 'badge' => 'Class', 'url' => "/tests/class/{$c->slug}"];
        }

        foreach ($this->whereTokens(EntranceExam::query()->where('is_active', true), $tokens, ['name', 'short_name'])->orderBy('name')->limit(5)->get(['name', 'short_name', 'slug']) as $e) {
            $items[] = ['group' => 'Classes & Exams', 'title' => $e->short_name, 'subtitle' => $e->name, 'badge' => 'Exam', 'url' => "/tests/entrance/{$e->slug}"];
        }

        foreach ($this->whereTokens(Subject::query()->where('is_active', true), $tokens, ['name'])->with(['schoolClass:id,slug,name', 'entranceExam:id,slug,short_name'])->orderBy('name')->limit(6)->get() as $s) {
            $url = $s->schoolClass ? "/tests/class/{$s->schoolClass->slug}" : ($s->entranceExam ? "/tests/entrance/{$s->entranceExam->slug}" : '/courses');
            $owner = $s->schoolClass?->name ?? $s->entranceExam?->short_name ?? 'Course';
            $items[] = ['group' => 'Subjects', 'title' => $s->name, 'subtitle' => $owner, 'badge' => 'Subject', 'url' => $url];
        }

        foreach ($this->whereTokens(Plan::query()->where('is_active', true), $tokens, ['name'])->orderBy('price')->limit(4)->get(['name', 'price']) as $p) {
            $items[] = ['group' => 'Plans', 'title' => $p->name, 'subtitle' => 'Subscription package · ₹'.number_format((float) $p->price), 'badge' => 'Plan', 'url' => '/pricing'];
        }

        return $this->ok(['items' => $items]);
    }

    /** GET /api/v1/search?q=&scope= */
    public function index(Request $request, ReviewAssigner $assigner): JsonResponse
    {
        $v = $request->validate([
            'q' => ['nullable', 'string', 'max:80'],
            'scope' => ['nullable', 'in:student'],
        ]);
        $raw = trim((string) ($v['q'] ?? ''));
        if (mb_strlen($raw) < 2) {
            return $this->ok(['items' => []]);
        }

        $tokens = $this->tokens($raw);
        $user = $request->user();
        // Staff previewing as a student (scope=student) strictly receive student-scoped items; never elevates privilege.
        $asStudent = ! $user->isStaff() || ($v['scope'] ?? null) === 'student';

        $items = $asStudent
            ? $this->studentItems($user, $tokens)
            : $this->staffItems($user, $raw, $tokens, $assigner);

        return $this->ok(['items' => $items]);
    }

    /**
     * Split query into up to 5 escaped LIKE tokens so partial and multi-word queries match accurately.
     *
     * @return list<string>
     */
    private function tokens(string $raw): array
    {
        $parts = preg_split('/\s+/u', trim($raw), -1, PREG_SPLIT_NO_EMPTY) ?: [];

        return array_values(array_slice(array_map(fn (string $t) => addcslashes($t, '%_\\'), $parts), 0, 5));
    }

    /**
     * Require every query token to appear in at least one of the listed columns.
     *
     * @template TModel of \Illuminate\Database\Eloquent\Model
     *
     * @param  Builder<TModel>  $query
     * @param  list<string>  $tokens
     * @param  list<string>  $columns
     * @return Builder<TModel>
     */
    private function whereTokens(Builder $query, array $tokens, array $columns): Builder
    {
        foreach ($tokens as $tok) {
            $like = "%{$tok}%";
            $query->where(function (Builder $w) use ($columns, $like) {
                foreach ($columns as $col) {
                    $w->orWhere($col, 'like', $like);
                }
            });
        }

        return $query;
    }

    /**
     * @param  list<string>  $tokens
     * @return list<array<string, string>>
     */
    private function studentItems(User $user, array $tokens): array
    {
        $items = [];

        foreach ($this->whereTokens(Test::query()->where('is_admin_managed', true)->where('status', Test::STATUS_PUBLISHED), $tokens, ['title'])->orderByDesc('id')->limit(6)->get(['id', 'title', 'access_type', 'total_questions', 'duration_minutes']) as $t) {
            $items[] = [
                'group' => 'Published Tests',
                'title' => $t->title,
                'subtitle' => "{$t->total_questions} Q · {$t->duration_minutes} min",
                'badge' => $t->access_type === 'free' ? 'Free Test' : 'Paid Test',
                'url' => '/test/start',
            ];
        }

        foreach (TestAttempt::query()->where('user_id', $user->id)->whereIn('status', [TestAttempt::SUBMITTED, TestAttempt::AUTO_SUBMITTED])->whereHas('test', fn (Builder $t) => $this->whereTokens($t, $tokens, ['title']))->with('test:id,title')->latest('submitted_at')->limit(5)->get() as $a) {
            $items[] = [
                'group' => 'My Results',
                'title' => $a->test?->title ?? 'Test attempt',
                'subtitle' => 'View result & detailed analysis',
                'badge' => 'Result',
                'url' => "/results/{$a->public_id}",
            ];
        }

        foreach ($this->whereTokens(Announcement::query()->visible(), $tokens, ['title'])->orderByDesc('published_at')->limit(4)->get(['title', 'priority']) as $a) {
            $items[] = [
                'group' => 'Announcements',
                'title' => $a->title,
                'subtitle' => $a->priority === Announcement::NORMAL ? 'Announcement' : ucfirst($a->priority).' announcement',
                'badge' => 'News',
                'url' => '/announcements',
            ];
        }

        foreach ($this->whereTokens(Subject::query()->where('is_active', true), $tokens, ['name'])->with(['schoolClass:id,slug,name', 'entranceExam:id,slug,short_name'])->orderBy('name')->limit(4)->get() as $s) {
            $url = $s->schoolClass ? "/tests/class/{$s->schoolClass->slug}" : ($s->entranceExam ? "/tests/entrance/{$s->entranceExam->slug}" : '/test/start');
            $owner = $s->schoolClass?->name ?? $s->entranceExam?->short_name ?? 'Course';
            $items[] = ['group' => 'Subjects', 'title' => $s->name, 'subtitle' => $owner, 'badge' => 'Subject', 'url' => $url];
        }

        foreach ($this->whereTokens(Topic::query()->where('is_active', true)->whereHas('subject', fn (Builder $s) => $s->where('is_active', true)), $tokens, ['name'])->with(['subject:id,name,class_id,entrance_exam_id', 'subject.schoolClass:id,name', 'subject.entranceExam:id,short_name'])->orderBy('name')->limit(4)->get() as $tp) {
            $owner = $tp->subject?->schoolClass?->name ?? $tp->subject?->entranceExam?->short_name;
            $sub = $tp->subject?->name ? ($owner ? "{$tp->subject->name} · {$owner}" : $tp->subject->name) : 'Topic test';
            $items[] = ['group' => 'Topics', 'title' => $tp->name, 'subtitle' => $sub, 'badge' => 'Topic', 'url' => '/test/start'];
        }

        foreach ($this->whereTokens(SchoolClass::query()->where('is_active', true), $tokens, ['name'])->orderBy('level')->limit(4)->get(['name', 'slug']) as $c) {
            $items[] = ['group' => 'Courses', 'title' => $c->name, 'subtitle' => 'View class syllabus & tests', 'badge' => 'Class', 'url' => "/tests/class/{$c->slug}"];
        }

        foreach ($this->whereTokens(EntranceExam::query()->where('is_active', true), $tokens, ['name', 'short_name'])->orderBy('name')->limit(4)->get(['name', 'short_name', 'slug']) as $e) {
            $items[] = ['group' => 'Courses', 'title' => $e->short_name, 'subtitle' => $e->name, 'badge' => 'Exam', 'url' => "/tests/entrance/{$e->slug}"];
        }

        return $items;
    }

    /**
     * Permission-driven staff search supporting built-in and custom RBAC roles.
     *
     * @param  list<string>  $tokens
     * @return list<array<string, string>>
     */
    private function staffItems(User $user, string $raw, array $tokens, ReviewAssigner $assigner): array
    {
        $items = [];

        // Only the super admin manages the team; members never see other staff accounts here.
        if ($user->role === User::ROLE_SUPER_ADMIN) {
            $staff = $this->whereTokens(User::query()->whereNot('role', User::ROLE_STUDENT), $tokens, ['name', 'email', 'mobile'])
                ->orderBy('name')->limit(4)->get(['id', 'name', 'role', 'status']);
            foreach ($staff as $member) {
                $roleLabel = ucwords(str_replace('_', ' ', (string) $member->role));
                $items[] = [
                    'group' => 'Team',
                    'title' => $member->name,
                    'subtitle' => $member->status === 'suspended' ? "{$roleLabel} · Inactive" : $roleLabel,
                    'badge' => 'Staff',
                    'url' => '/dashboard/team',
                ];
            }
        }

        if ($user->hasAccess('students', 'view')) {
            $numericId = preg_match('/^(?:ss-)?0*(\d+)$/i', trim($raw), $m) ? (int) $m[1] : null;
            $students = User::query()
                ->where('role', User::ROLE_STUDENT)
                ->whereNotNull('email_verified_at')
                ->where(function (Builder $q) use ($tokens, $numericId) {
                    if ($numericId) {
                        $q->where('id', $numericId)->orWhere(fn (Builder $w) => $this->whereTokens($w, $tokens, ['name', 'email', 'mobile']));
                    } else {
                        $this->whereTokens($q, $tokens, ['name', 'email', 'mobile']);
                    }
                })
                ->with('profile:user_id,current_class,target_exam')
                ->orderByDesc('id')->limit(5)->get(['id', 'name']);
            foreach ($students as $s) {
                $code = IdCipher::studentCode($s->id);
                $course = $s->profile?->current_class ? "Class {$s->profile->current_class}" : ($s->profile?->target_exam ?: null);
                $items[] = [
                    'group' => 'Students',
                    'title' => $s->name,
                    'subtitle' => $course ? "Student profile · {$course}" : 'Student profile',
                    'badge' => $code,
                    'url' => '/dashboard/students/'.IdCipher::encode($s->id),
                ];
            }
        }

        if ($user->hasAccess('tests', 'view')) {
            foreach ($this->whereTokens(Test::query()->where('is_admin_managed', true), $tokens, ['title'])->orderByDesc('id')->limit(5)->get(['id', 'title', 'status', 'access_type']) as $t) {
                $items[] = ['group' => 'Tests', 'title' => $t->title, 'subtitle' => ucfirst($t->access_type).' · '.ucfirst($t->status), 'badge' => 'Test', 'url' => '/dashboard/tests/'.IdCipher::encode($t->id)];
            }
        }

        if ($user->hasAccess('questions', 'view')) {
            $canEdit = $user->hasAccess('questions', 'update');
            foreach ($this->whereTokens(Question::query(), $tokens, ['text'])->orderByDesc('id')->limit(5)->get(['id', 'text', 'status', 'difficulty']) as $qu) {
                $clean = trim(strip_tags((string) $qu->text));
                $items[] = [
                    'group' => 'Questions',
                    'title' => mb_strimwidth($clean, 0, 85, '…'),
                    'subtitle' => ucfirst($qu->difficulty).' · '.ucfirst($qu->status),
                    'badge' => 'Question',
                    'url' => $canEdit ? '/dashboard/questions/'.IdCipher::encode($qu->id).'/edit' : '/dashboard/questions/all?search='.rawurlencode($raw),
                ];
            }
        } elseif ($user->hasAccess('review', 'view')) {
            // Reviewers strictly search their own assigned queue (same ownership scope as QuestionReviewController).
            $ownShare = $assigner->reviewsOwnShare($user);
            if ($ownShare) {
                $assigner->assignWaiting();
            }
            $reviewQuery = Question::query()
                ->where('status', Question::STATUS_REVIEW)
                ->when($ownShare, fn (Builder $q) => $q->where('assigned_to', $user->id));
            foreach ($this->whereTokens($reviewQuery, $tokens, ['text'])->orderByDesc('id')->limit(5)->get(['id', 'text', 'difficulty']) as $qu) {
                $clean = trim(strip_tags((string) $qu->text));
                $items[] = ['group' => 'Review Queue', 'title' => mb_strimwidth($clean, 0, 85, '…'), 'subtitle' => ucfirst($qu->difficulty).' · Waiting review', 'badge' => 'Review', 'url' => '/dashboard/review/'.IdCipher::encode($qu->id).'/edit'];
            }
        }

        if ($user->hasAccess('courses', 'view') || $user->hasAccess('catalog', 'view')) {
            $coursesEnabled = $user->hasAccess('courses', 'view');
            foreach ($this->whereTokens(SchoolClass::query(), $tokens, ['name'])->orderBy('level')->limit(4)->get(['id', 'name']) as $c) {
                $items[] = ['group' => 'Courses', 'title' => $c->name, 'subtitle' => 'Course overview & subjects', 'badge' => 'Class', 'url' => $coursesEnabled ? '/dashboard/courses/class/'.IdCipher::encode($c->id) : '/dashboard/catalog'];
            }
            foreach ($this->whereTokens(EntranceExam::query(), $tokens, ['name', 'short_name'])->orderBy('name')->limit(4)->get(['id', 'short_name', 'name']) as $e) {
                $items[] = ['group' => 'Courses', 'title' => $e->short_name, 'subtitle' => $e->name, 'badge' => 'Exam', 'url' => $coursesEnabled ? '/dashboard/courses/entrance/'.IdCipher::encode($e->id) : '/dashboard/catalog'];
            }
            foreach ($this->whereTokens(Subject::query(), $tokens, ['name'])->with(['schoolClass:id,name', 'entranceExam:id,short_name'])->orderBy('name')->limit(4)->get() as $s) {
                $url = $coursesEnabled
                    ? ($s->class_id ? '/dashboard/courses/class/'.IdCipher::encode($s->class_id) : ($s->entrance_exam_id ? '/dashboard/courses/entrance/'.IdCipher::encode($s->entrance_exam_id) : '/dashboard/courses'))
                    : '/dashboard/catalog';
                $items[] = ['group' => 'Subjects', 'title' => $s->name, 'subtitle' => $s->schoolClass?->name ?? $s->entranceExam?->short_name ?? 'Course', 'badge' => 'Subject', 'url' => $url];
            }
        }

        if ($user->hasAccess('announcements', 'view')) {
            foreach ($this->whereTokens(Announcement::query(), $tokens, ['title'])->orderByDesc('id')->limit(4)->get(['title', 'status']) as $a) {
                $items[] = ['group' => 'Announcements', 'title' => $a->title, 'subtitle' => ucfirst($a->status), 'badge' => 'News', 'url' => '/dashboard/announcements'];
            }
        }

        if ($user->hasAccess('plans', 'view')) {
            foreach ($this->whereTokens(Plan::query(), $tokens, ['name'])->orderBy('price')->limit(4)->get(['name', 'price', 'is_active']) as $p) {
                $items[] = [
                    'group' => 'Plans',
                    'title' => $p->name,
                    'subtitle' => '₹'.number_format((float) $p->price).($p->is_active ? ' · Active' : ' · Inactive'),
                    'badge' => 'Plan',
                    'url' => '/dashboard/plans',
                ];
            }
        }

        if ($user->hasAccess('coupons', 'view')) {
            foreach ($this->whereTokens(Coupon::query(), $tokens, ['code', 'description'])->orderByDesc('id')->limit(4)->get(['code', 'type', 'value', 'is_active']) as $cp) {
                $off = $cp->type === Coupon::PERCENT ? "{$cp->value}% off" : "₹{$cp->value} off";
                $items[] = [
                    'group' => 'Coupons',
                    'title' => $cp->code,
                    'subtitle' => $off.($cp->is_active ? ' · Active' : ' · Inactive'),
                    'badge' => 'Coupon',
                    'url' => '/dashboard/coupons',
                ];
            }
        }

        if ($user->hasAccess('messages', 'view')) {
            $ticketId = preg_match('/^#?T-?0*(\d+)$/i', trim($raw), $tm) ? (int) $tm[1] : null;
            $tickets = SupportTicket::query()
                ->where(function (Builder $q) use ($tokens, $ticketId) {
                    if ($ticketId) {
                        $q->where('id', $ticketId)->orWhere(fn (Builder $w) => $this->whereTokens($w, $tokens, ['subject']));
                    } else {
                        $this->whereTokens($q, $tokens, ['subject']);
                    }
                })
                ->with('user:id,name')->latest('last_activity_at')->limit(4)->get();
            foreach ($tickets as $tk) {
                $items[] = [
                    'group' => 'Messages',
                    'title' => $tk->subject,
                    'subtitle' => "#{$tk->number()} · ".($tk->user?->name ?? 'Student'),
                    'badge' => ucfirst($tk->status),
                    'url' => "/dashboard/messages?ticket={$tk->id}",
                ];
            }
        }

        if ($user->hasAccess('revenue', 'view')) {
            $payments = Payment::query()
                ->where(function (Builder $w) use ($tokens) {
                    $this->whereTokens($w, $tokens, ['razorpay_payment_id', 'razorpay_order_id']);
                })
                ->orWhereHas('user', fn (Builder $u) => $this->whereTokens($u, $tokens, ['name']))
                ->with(['user:id,name'])->latest('id')->limit(4)->get();
            foreach ($payments as $pay) {
                $items[] = [
                    'group' => 'Payments',
                    'title' => $pay->razorpay_payment_id ?: ($pay->razorpay_order_id ?: "Payment #{$pay->id}"),
                    'subtitle' => ($pay->user?->name ?? 'Student').' · ₹'.number_format($pay->amount_paise / 100, 0),
                    'badge' => ucfirst($pay->status),
                    'url' => '/dashboard/revenue/payments/'.IdCipher::encode($pay->id),
                ];
            }
        }

        return $items;
    }
}
