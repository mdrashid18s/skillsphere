<?php

namespace App\Services\Announcements;

use App\Exceptions\ApiException;
use App\Models\Announcement;
use App\Models\EntranceExam;
use App\Models\SchoolClass;
use App\Models\Subscription;
use App\Models\User;
use App\Services\Email\RichText;
use App\Support\Section;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Announcements: written and published in the admin panel, read by students.
 * Every change runs in a transaction; reads are stored once per student (announcement_reads is unique).
 */
class AnnouncementService
{
    /** States the admin list can filter by (see Announcement::state). */
    public const STATES = ['live', 'scheduled', 'draft', 'expired', 'unpublished'];

    /**
     * Admin list, newest first.
     *
     * @param  array{state?: ?string, priority?: ?string, q?: ?string, perPage?: ?int}  $filters
     */
    public function adminList(array $filters): LengthAwarePaginator
    {
        $q = trim((string) ($filters['q'] ?? ''));

        return Announcement::query()
            ->with('author:id,name', 'editor:id,name', 'schoolClass:id,name', 'exam:id,name,short_name')
            ->withCount('reads')
            ->when($filters['state'] ?? null, fn (Builder $query, string $state) => $this->whereState($query, $state))
            ->when($filters['priority'] ?? null, fn (Builder $query, string $priority) => $query->where('priority', $priority))
            ->when($q !== '', fn (Builder $query) => $query->where(fn (Builder $w) => $w->where('title', 'like', "%{$q}%")->orWhere('content', 'like', "%{$q}%")))
            ->orderByDesc('updated_at')->orderByDesc('id')
            ->paginate(min(50, max(1, (int) ($filters['perPage'] ?? 15))));
    }

    /** @return array{total: int, live: int, scheduled: int, draft: int, expired: int, unpublished: int, students: int} */
    public function stats(): array
    {
        $now = now();
        $row = Announcement::query()->toBase()
            ->selectRaw('COUNT(*) AS total')
            ->selectRaw("SUM(CASE WHEN status = 'published' AND published_at <= ? AND (expires_at IS NULL OR expires_at > ?) THEN 1 ELSE 0 END) AS live", [$now, $now])
            ->selectRaw("SUM(CASE WHEN status = 'published' AND published_at > ? THEN 1 ELSE 0 END) AS scheduled", [$now])
            ->selectRaw("SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft")
            ->selectRaw("SUM(CASE WHEN status = 'published' AND expires_at <= ? THEN 1 ELSE 0 END) AS expired", [$now])
            ->selectRaw("SUM(CASE WHEN status = 'unpublished' THEN 1 ELSE 0 END) AS unpublished")
            ->first();

        return [
            'total' => (int) ($row->total ?? 0),
            'live' => (int) ($row->live ?? 0),
            'scheduled' => (int) ($row->scheduled ?? 0),
            'draft' => (int) ($row->draft ?? 0),
            'expired' => (int) ($row->expired ?? 0),
            'unpublished' => (int) ($row->unpublished ?? 0),
            'students' => User::query()->where('role', User::ROLE_STUDENT)->count(),
        ];
    }

    /** @param  array{title: string, content: string, body?: ?array<string, mixed>, priority: string, audience?: string, classId?: ?int, examId?: ?int, action: string, publishAt?: ?string, expiresAt?: ?string}  $data */
    public function create(array $data, User $admin): Announcement
    {
        return DB::transaction(function () use ($data, $admin) {
            $announcement = new Announcement(['created_by' => $admin->id, 'status' => Announcement::DRAFT]);

            return $this->fillAndSave($announcement, $data, $admin);
        });
    }

    /** @param  array{title: string, content: string, body?: ?array<string, mixed>, priority: string, audience?: string, classId?: ?int, examId?: ?int, action: string, publishAt?: ?string, expiresAt?: ?string}  $data */
    public function update(Announcement $announcement, array $data, User $admin): Announcement
    {
        return DB::transaction(fn () => $this->fillAndSave($announcement, $data, $admin));
    }

    /** Out now, or at its publish time when that is still ahead (scheduled). */
    public function publish(Announcement $announcement, User $admin): Announcement
    {
        return DB::transaction(function () use ($announcement, $admin) {
            $publishAt = $announcement->published_at !== null && $announcement->published_at->isFuture() ? $announcement->published_at : now();
            $this->ensureExpiryAfter($publishAt, $announcement->expires_at);
            $announcement->forceFill(['status' => Announcement::PUBLISHED, 'published_at' => $publishAt, 'updated_by' => $admin->id])->save();

            return $announcement;
        });
    }

    /** Taken down: students stop seeing it; it can be published again. */
    public function unpublish(Announcement $announcement, User $admin): Announcement
    {
        return DB::transaction(function () use ($announcement, $admin) {
            $announcement->forceFill(['status' => Announcement::UNPUBLISHED, 'updated_by' => $admin->id])->save();

            return $announcement;
        });
    }

    /** Deletes it, every read of it (announcement_reads cascades) and its photo. */
    public function delete(Announcement $announcement): void
    {
        $path = $announcement->image_path;
        DB::transaction(fn () => $announcement->delete());
        if ($path) {
            Storage::disk('public')->delete($path);
        }
    }

    /** Puts a photo on it (replacing any earlier one). */
    public function setImage(Announcement $announcement, UploadedFile $image, User $admin): Announcement
    {
        $old = $announcement->image_path;
        $announcement->forceFill(['image_path' => $image->store('announcements', 'public'), 'updated_by' => $admin->id])->save();
        if ($old) {
            Storage::disk('public')->delete($old);
        }

        return $announcement;
    }

    /** Takes the photo off. */
    public function removeImage(Announcement $announcement, User $admin): Announcement
    {
        if ($announcement->image_path) {
            Storage::disk('public')->delete($announcement->image_path);
            $announcement->forceFill(['image_path' => null, 'updated_by' => $admin->id])->save();
        }

        return $announcement;
    }

    /**
     * Classes and exams for the School / Entrance dropdowns (inactive ones too, marked, so an old
     * announcement still shows its choice when edited).
     *
     * @return array{classes: list<array{id: int, name: string, isActive: bool}>, exams: list<array{id: int, name: string, isActive: bool}>}
     */
    public function audiences(): array
    {
        return [
            'classes' => SchoolClass::query()->orderBy('level')->orderBy('id')->get(['id', 'name', 'is_active'])
                ->map(fn (SchoolClass $c) => ['id' => $c->id, 'name' => $c->name, 'isActive' => (bool) $c->is_active])->all(),
            'exams' => EntranceExam::query()->orderBy('id')->get(['id', 'name', 'short_name', 'is_active'])
                ->map(fn (EntranceExam $e) => ['id' => $e->id, 'name' => $e->short_name ?: $e->name, 'isActive' => (bool) $e->is_active])->all(),
        ];
    }

    /** A student's announcements, newest first, each with read / unread. */
    public function feedFor(User $student, bool $unreadOnly = false, int $perPage = 10): LengthAwarePaginator
    {
        return $this->visibleTo($student)->withReadBy($student)
            ->when($unreadOnly, fn (Builder $q) => $q->whereDoesntHave('reads', fn (Builder $r) => $r->where('user_id', $student->id)))
            ->orderByDesc('published_at')->orderByDesc('id')
            ->paginate(min(50, max(1, $perPage)));
    }

    public function unreadCount(User $student): int
    {
        return $this->visibleTo($student)->whereDoesntHave('reads', fn (Builder $r) => $r->where('user_id', $student->id))->count();
    }

    /** The announcement as this student sees it (404 when it is not out, or not for them). */
    public function findForStudent(Announcement $announcement, User $student): Announcement
    {
        $this->ensureVisibleTo($announcement, $student);

        return Announcement::query()->whereKey($announcement->id)->withReadBy($student)->firstOrFail();
    }

    /** Marks one announcement read; reading it again changes nothing. */
    public function markRead(Announcement $announcement, User $student): void
    {
        $this->ensureVisibleTo($announcement, $student);
        DB::table('announcement_reads')->insertOrIgnore(['announcement_id' => $announcement->id, 'user_id' => $student->id, 'read_at' => now()]);
    }

    /**
     * The classes and exams a student belongs to: the class and exam in their profile, and those of
     * packages still running. Staff see every announcement (they check what students get).
     *
     * @return array{classes: list<int>, exams: list<int>}|null null = no filter (staff)
     */
    public function coursesOf(User $student): ?array
    {
        if ($student->isStaff()) {
            return null;
        }
        $profile = $student->profile()->first(['current_class', 'target_exam']);
        $packages = Subscription::query()->where('user_id', $student->id)->current()->get(['class_id', 'entrance_exam_id']);

        $classes = $packages->pluck('class_id')
            ->push($profile?->current_class ? SchoolClass::query()->where('level', $profile->current_class)->value('id') : null);
        $exams = $packages->pluck('entrance_exam_id')
            ->push($profile?->target_exam ? EntranceExam::query()->where('short_name', $profile->target_exam)->orWhere('name', $profile->target_exam)->value('id') : null);

        return [
            'classes' => $classes->filter()->map(fn ($id) => (int) $id)->unique()->values()->all(),
            'exams' => $exams->filter()->map(fn ($id) => (int) $id)->unique()->values()->all(),
        ];
    }

    /** Out right now and meant for this student. */
    private function visibleTo(User $student): Builder
    {
        $courses = $this->coursesOf($student);

        return Announcement::query()->visible()
            ->when($courses !== null, fn (Builder $q) => $q->forAudience($courses, Section::for($student)));
    }

    private function ensureVisibleTo(Announcement $announcement, User $student): void
    {
        $courses = $this->coursesOf($student);
        abort_unless(
            $announcement->isVisible() && ($courses === null || $announcement->isForAudience($courses, Section::for($student))),
            404,
            'This announcement is not available.',
        );
    }

    /** Marks every announcement the student can see as read. */
    public function markAllRead(User $student): void
    {
        $now = now();
        $this->visibleTo($student)->whereDoesntHave('reads', fn (Builder $r) => $r->where('user_id', $student->id))
            ->select('id')->chunkById(500, function ($rows) use ($student, $now) {
                DB::table('announcement_reads')->insertOrIgnore(
                    $rows->map(fn (Announcement $a) => ['announcement_id' => $a->id, 'user_id' => $student->id, 'read_at' => $now])->all()
                );
            });
    }

    /** @param  array{title: string, content: string, body?: ?array<string, mixed>, priority: string, audience?: string, classId?: ?int, examId?: ?int, action: string, publishAt?: ?string, expiresAt?: ?string}  $data */
    private function fillAndSave(Announcement $announcement, array $data, User $admin): Announcement
    {
        $publishAt = isset($data['publishAt']) ? Carbon::parse($data['publishAt'])->setTimezone(config('app.timezone')) : null;
        $expiresAt = isset($data['expiresAt']) ? Carbon::parse($data['expiresAt'])->setTimezone(config('app.timezone')) : null;

        if ($data['action'] === 'publish') {
            // Editing one that is already out keeps its publish time; otherwise out now unless a later time is set.
            $alreadyOut = $announcement->status === Announcement::PUBLISHED && $announcement->published_at?->isPast();
            $publishAt = match (true) {
                $publishAt !== null && $publishAt->isFuture() => $publishAt,
                $alreadyOut => $announcement->published_at,
                default => now(),
            };
            $this->ensureExpiryAfter($publishAt, $expiresAt);
            $status = Announcement::PUBLISHED;
        } else {
            $status = Announcement::DRAFT;
        }

        $audience = $data['audience'] ?? Announcement::FOR_ALL;
        $announcement->fill([
            'title' => $data['title'],
            'content' => $data['content'],
            'body' => $data['body'] ?? RichText::fromPlain($data['content']),
            'priority' => $data['priority'],
            'audience' => $audience,
            'class_id' => $audience === Announcement::FOR_CLASS ? ($data['classId'] ?? null) : null,
            'entrance_exam_id' => $audience === Announcement::FOR_ENTRANCE ? ($data['examId'] ?? null) : null,
            'published_at' => $publishAt,
            'expires_at' => $expiresAt,
        ]);
        $announcement->forceFill(['status' => $status, 'updated_by' => $admin->id])->save();

        return $announcement;
    }

    private function ensureExpiryAfter(Carbon $publishAt, ?Carbon $expiresAt): void
    {
        if ($expiresAt !== null && $expiresAt->lte($publishAt)) {
            throw new ApiException(422, 'The expiry must be later than the publish time.', 'validation_error', ['expiresAt' => ['The expiry must be later than the publish time.']]);
        }
    }

    private function whereState(Builder $query, string $state): void
    {
        $now = now();
        match ($state) {
            'live' => $query->visible(),
            'scheduled' => $query->where('status', Announcement::PUBLISHED)->where('published_at', '>', $now),
            'expired' => $query->where('status', Announcement::PUBLISHED)->where('expires_at', '<=', $now),
            default => $query->where('status', $state),
        };
    }
}
