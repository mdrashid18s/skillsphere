<?php

namespace App\Models;

use App\Support\Section;
use Database\Factories\AnnouncementFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

/**
 * A message from the admin panel to students (shown under the bell and on the Announcements page):
 * to every student, to School students (all, or one class) or to Entrance students (all, or one exam).
 *
 * Students see it while it is published, its publish time has come and it has not expired.
 * A future publish time makes it "scheduled"; a past expiry makes it "expired" (both still status = published).
 */
class Announcement extends Model
{
    /** @use HasFactory<AnnouncementFactory> */
    use HasFactory;

    public const DRAFT = 'draft';

    public const PUBLISHED = 'published';

    public const UNPUBLISHED = 'unpublished';

    public const STATUSES = [self::DRAFT, self::PUBLISHED, self::UNPUBLISHED];

    public const NORMAL = 'normal';

    public const IMPORTANT = 'important';

    public const URGENT = 'urgent';

    public const PRIORITIES = [self::NORMAL, self::IMPORTANT, self::URGENT];

    /** Every student. */
    public const FOR_ALL = 'all';

    /** School students: one class (class_id), or every class when class_id is empty. */
    public const FOR_CLASS = 'class';

    /** Entrance students: one exam (entrance_exam_id), or every exam when it is empty. */
    public const FOR_ENTRANCE = 'entrance';

    public const AUDIENCES = [self::FOR_ALL, self::FOR_CLASS, self::FOR_ENTRANCE];

    /** `body` is the formatted message (RichText JSON); `content` the same words as plain text, for search and previews. */
    protected $fillable = ['title', 'content', 'body', 'image_path', 'priority', 'audience', 'class_id', 'entrance_exam_id', 'status', 'published_at', 'expires_at', 'created_by', 'updated_by'];

    protected function casts(): array
    {
        return ['body' => 'array', 'published_at' => 'datetime', 'expires_at' => 'datetime'];
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function editor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function reads(): HasMany
    {
        return $this->hasMany(AnnouncementRead::class);
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function exam(): BelongsTo
    {
        return $this->belongsTo(EntranceExam::class, 'entrance_exam_id');
    }

    /**
     * Only the announcements meant for a student with these classes / exams.
     * On the Classes site ($section "class") entrance announcements are left out, and the other way round.
     *
     * @param  array{classes: list<int>, exams: list<int>}  $courses
     */
    public function scopeForAudience(Builder $query, array $courses, ?string $section = null): Builder
    {
        return $query->where(function (Builder $q) use ($courses, $section) {
            $q->where('audience', self::FOR_ALL);
            if ($section !== Section::ENTRANCE && $courses['classes'] !== []) {
                $q->orWhere(fn (Builder $w) => $w->where('audience', self::FOR_CLASS)
                    ->where(fn (Builder $c) => $c->whereNull('class_id')->orWhereIn('class_id', $courses['classes'])));
            }
            if ($section !== Section::CLASSES && $courses['exams'] !== []) {
                $q->orWhere(fn (Builder $w) => $w->where('audience', self::FOR_ENTRANCE)
                    ->where(fn (Builder $e) => $e->whereNull('entrance_exam_id')->orWhereIn('entrance_exam_id', $courses['exams'])));
            }
        });
    }

    /**
     * Same rule as scopeForAudience, for one loaded announcement.
     *
     * @param  array{classes: list<int>, exams: list<int>}  $courses
     */
    public function isForAudience(array $courses, ?string $section = null): bool
    {
        return match ($this->audience) {
            self::FOR_CLASS => $section !== Section::ENTRANCE && $courses['classes'] !== []
                && ($this->class_id === null || in_array((int) $this->class_id, $courses['classes'], true)),
            self::FOR_ENTRANCE => $section !== Section::CLASSES && $courses['exams'] !== []
                && ($this->entrance_exam_id === null || in_array((int) $this->entrance_exam_id, $courses['exams'], true)),
            default => true,
        };
    }

    /** Full address of the photo, or null. */
    public function imageUrl(): ?string
    {
        return $this->image_path ? Storage::disk('public')->url($this->image_path) : null;
    }

    /** "All students" · "School · Class 10" · "School · All classes" · "Entrance · JEE Main" · "Entrance · All exams" */
    public function audienceLabel(): string
    {
        return match ($this->audience) {
            self::FOR_CLASS => 'School · '.($this->class_id ? ($this->schoolClass?->name ?? 'Class') : 'All classes'),
            self::FOR_ENTRANCE => 'Entrance · '.($this->entrance_exam_id ? ($this->exam?->short_name ?: $this->exam?->name ?? 'Exam') : 'All exams'),
            default => 'All students',
        };
    }

    /** What students see right now: published, out already, not expired. */
    public function scopeVisible(Builder $query): Builder
    {
        $now = now();

        return $query->where('status', self::PUBLISHED)
            ->whereNotNull('published_at')->where('published_at', '<=', $now)
            ->where(fn (Builder $q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', $now));
    }

    /** Adds is_read (0 / 1) for this user, in the same query (no query per row). */
    public function scopeWithReadBy(Builder $query, User $user): Builder
    {
        return $query->withExists(['reads as is_read' => fn (Builder $q) => $q->where('user_id', $user->id)]);
    }

    public function isVisible(): bool
    {
        return $this->status === self::PUBLISHED
            && $this->published_at !== null && $this->published_at->lte(now())
            && ($this->expires_at === null || $this->expires_at->gt(now()));
    }

    /** draft · scheduled · live · expired · unpublished: the status as the admin list shows it. */
    public function state(): string
    {
        if ($this->status !== self::PUBLISHED) {
            return $this->status;
        }
        if ($this->expires_at !== null && $this->expires_at->lte(now())) {
            return 'expired';
        }

        return $this->published_at !== null && $this->published_at->gt(now()) ? 'scheduled' : 'live';
    }

    /** @return array<string, mixed> */
    public function toStudentApi(): array
    {
        return [
            'id' => (string) $this->id,
            'title' => $this->title,
            'content' => $this->content,
            'body' => $this->body,
            'imageUrl' => $this->imageUrl(),
            'priority' => $this->priority,
            'publishedAt' => $this->published_at?->toIso8601String(),
            'expiresAt' => $this->expires_at?->toIso8601String(),
            'read' => (bool) ($this->is_read ?? false),
        ];
    }

    /** @return array<string, mixed> */
    public function toAdminApi(): array
    {
        return [
            'id' => (string) $this->id,
            'title' => $this->title,
            'content' => $this->content,
            'body' => $this->body,
            'imageUrl' => $this->imageUrl(),
            'priority' => $this->priority,
            'audience' => $this->audience ?? self::FOR_ALL,
            'classId' => $this->class_id,
            'examId' => $this->entrance_exam_id,
            'audienceLabel' => $this->audienceLabel(),
            'status' => $this->status,
            'state' => $this->state(),
            'publishedAt' => $this->published_at?->toIso8601String(),
            'expiresAt' => $this->expires_at?->toIso8601String(),
            'reads' => (int) ($this->reads_count ?? 0),
            'createdBy' => $this->author?->name,
            'updatedBy' => $this->editor?->name,
            'createdAt' => $this->created_at?->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String(),
        ];
    }
}
