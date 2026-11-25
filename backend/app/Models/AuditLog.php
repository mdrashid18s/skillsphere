<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One change made by an admin (see AuditAdminChanges middleware). */
class AuditLog extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['user_id', 'user_name', 'action', 'method', 'path', 'entity_type', 'entity_id', 'changes', 'status', 'ip_address', 'user_agent'];

    protected function casts(): array
    {
        return ['changes' => 'array', 'status' => 'integer'];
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
            'userId' => $this->user_id ? (string) $this->user_id : null,
            'userName' => $this->user_name,
            'action' => $this->action,
            'method' => $this->method,
            'path' => $this->path,
            'entityType' => $this->entity_type,
            'entityId' => $this->entity_id,
            'changes' => $this->changes,
            'status' => $this->status,
            'ip' => $this->ip_address,
            'at' => $this->created_at?->toIso8601String(),
        ];
    }
}
