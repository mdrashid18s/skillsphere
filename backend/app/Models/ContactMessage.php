<?php

namespace App\Models;

use Database\Factories\ContactMessageFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A message sent from the public Contact us page; the super admin reads and answers it by email. */
class ContactMessage extends Model
{
    /** @use HasFactory<ContactMessageFactory> */
    use HasFactory;

    public const TOPICS = ['general', 'payment', 'technical', 'content', 'other'];

    public const STATUSES = ['new', 'replied', 'closed'];

    protected $fillable = ['user_id', 'name', 'email', 'phone', 'topic', 'message', 'status', 'ip', 'replied_at'];

    protected function casts(): array
    {
        return ['replied_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return array<string, mixed> */
    public function toApi(): array
    {
        return [
            'id' => (string) $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'topic' => $this->topic,
            'message' => $this->message,
            'status' => $this->status,
            'studentId' => $this->user_id ? (string) $this->user_id : null,
            'createdAt' => $this->created_at->toIso8601String(),
            'repliedAt' => $this->replied_at?->toIso8601String(),
        ];
    }
}
