<?php

namespace App\Models;

use Database\Factories\SupportTicketFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A problem a registered student raised from their Messages page ("query" in the admin panel).
 * The conversation is in SupportTicketMessage; status moves open → answered → closed.
 */
class SupportTicket extends Model
{
    /** @use HasFactory<SupportTicketFactory> */
    use HasFactory;

    /** Same topics as the Contact us form. */
    public const CATEGORIES = ContactMessage::TOPICS;

    /** Waiting for the team. */
    public const OPEN = 'open';

    /** The team replied; waiting for the student. */
    public const ANSWERED = 'answered';

    public const CLOSED = 'closed';

    public const STATUSES = [self::OPEN, self::ANSWERED, self::CLOSED];

    protected $fillable = ['user_id', 'subject', 'category', 'status', 'last_activity_at', 'closed_at'];

    protected function casts(): array
    {
        return ['last_activity_at' => 'datetime', 'closed_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(SupportTicketMessage::class)->orderBy('id');
    }

    /** "T-00012": the number shown to students and admins. */
    public function number(): string
    {
        return 'T-'.str_pad((string) $this->id, 5, '0', STR_PAD_LEFT);
    }

    /**
     * Adds a message to the conversation and moves the status: a team reply → answered,
     * a student reply → open (a closed ticket opens again).
     */
    public function reply(User $author, string $body, bool $isStaff): SupportTicketMessage
    {
        $message = $this->messages()->create(['user_id' => $author->id, 'is_staff' => $isStaff, 'body' => trim($body)]);
        $this->update([
            'status' => $isStaff ? self::ANSWERED : self::OPEN,
            'last_activity_at' => now(),
            'closed_at' => null,
        ]);

        return $message;
    }

    /**
     * @param  bool  $withMessages  include the whole conversation (detail view)
     * @return array<string, mixed>
     */
    public function toApi(bool $withMessages = false, bool $withStudent = false): array
    {
        $last = $this->relationLoaded('messages') ? $this->messages->last() : $this->messages()->latest('id')->first();

        return [
            'id' => (string) $this->id,
            'number' => $this->number(),
            'subject' => $this->subject,
            'category' => $this->category,
            'status' => $this->status,
            'preview' => $last ? mb_strimwidth($last->body, 0, 140, '…') : null,
            'lastFromStaff' => (bool) $last?->is_staff,
            'messagesCount' => $this->relationLoaded('messages') ? $this->messages->count() : $this->messages()->count(),
            'createdAt' => $this->created_at->toIso8601String(),
            'lastActivityAt' => ($this->last_activity_at ?? $this->created_at)->toIso8601String(),
            'closedAt' => $this->closed_at?->toIso8601String(),
            ...($withStudent ? ['student' => [
                'id' => (string) $this->user_id,
                'name' => $this->user?->name,
                'email' => $this->user?->email,
                'mobile' => $this->user?->mobile,
            ]] : []),
            ...($withMessages ? ['messages' => $this->messages->map(fn (SupportTicketMessage $m) => $m->toApi())->all()] : []),
        ];
    }
}
