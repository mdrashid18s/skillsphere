<?php

namespace App\Models;

use Database\Factories\SupportTicketMessageFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One message in a support ticket's conversation, from the student or the support team. */
class SupportTicketMessage extends Model
{
    /** @use HasFactory<SupportTicketMessageFactory> */
    use HasFactory;

    protected $fillable = ['support_ticket_id', 'user_id', 'is_staff', 'body'];

    protected function casts(): array
    {
        return ['is_staff' => 'boolean'];
    }

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(SupportTicket::class, 'support_ticket_id');
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** @return array<string, mixed> */
    public function toApi(): array
    {
        return [
            'id' => (string) $this->id,
            'body' => $this->body,
            'fromStaff' => $this->is_staff,
            // Students see "Support team", never an admin's own name.
            'author' => $this->is_staff ? 'Support team' : $this->author?->name,
            'createdAt' => $this->created_at->toIso8601String(),
        ];
    }
}
