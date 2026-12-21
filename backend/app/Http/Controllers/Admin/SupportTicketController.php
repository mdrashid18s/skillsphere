<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\SupportReplyRequest;
use App\Models\SupportTicket;
use App\Notifications\StudentMessage;
use App\Support\IdCipher;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Super admin → Messages → Queries: tickets raised by registered students, answered in the panel. */
class SupportTicketController extends Controller
{
    /** GET /admin/support-tickets?status=open|answered|closed|all&search= */
    public function index(Request $request): JsonResponse
    {
        $v = $request->validate([
            'status' => ['nullable', Rule::in([...SupportTicket::STATUSES, 'all'])],
            'search' => ['nullable', 'string', 'max:100'],
        ]);
        $status = $v['status'] ?? 'all';
        $search = trim((string) ($v['search'] ?? ''));

        $tickets = SupportTicket::query()->with(['user:id,name,email,mobile', 'messages'])
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $id = (int) ltrim((string) preg_replace('/^#?T-?/i', '', $search), '0');
                $q->where(fn ($w) => $w->where('subject', 'like', $like)
                    ->when($id > 0, fn ($x) => $x->orWhere('id', $id))
                    ->orWhereHas('user', fn ($u) => $u->where('name', 'like', $like)->orWhere('email', 'like', $like)->orWhere('mobile', 'like', $like)));
            })
            // Waiting for the team first, then the newest activity.
            ->orderByRaw("CASE WHEN status = 'open' THEN 0 WHEN status = 'answered' THEN 1 ELSE 2 END")
            ->latest('last_activity_at')->latest('id')
            ->limit(500)->get();

        return $this->ok([
            'counts' => SupportTicket::query()->select('status', DB::raw('COUNT(*) AS total'))->groupBy('status')->pluck('total', 'status'),
            'items' => $tickets->map(fn (SupportTicket $t) => $t->toApi(false, true))->all(),
        ]);
    }

    /** GET /admin/support-tickets/{ticket} — the whole conversation. */
    public function show(SupportTicket $ticket): JsonResponse
    {
        return $this->ok($ticket->load(['user:id,name,email,mobile', 'messages'])->toApi(true, true));
    }

    /** POST /admin/support-tickets/{ticket}/messages { body } — the student sees it in Messages and under the bell. */
    public function reply(SupportReplyRequest $request, SupportTicket $ticket): JsonResponse
    {
        $ticket->reply($request->user(), $request->validated('body'), true);
        $ticket->user?->notify(new StudentMessage(
            'support',
            "Reply to your query #{$ticket->number()}",
            mb_strimwidth($request->validated('body'), 0, 160, '…'),
            '/messages?ticket='.IdCipher::encode($ticket->id),
        ));

        return $this->ok($ticket->load(['user:id,name,email,mobile', 'messages'])->toApi(true, true));
    }

    /** PUT /admin/support-tickets/{ticket} { status } — close a solved query or open it again. */
    public function update(Request $request, SupportTicket $ticket): JsonResponse
    {
        $status = $request->validate(['status' => ['required', Rule::in(SupportTicket::STATUSES)]])['status'];
        $ticket->update([
            'status' => $status,
            'closed_at' => $status === SupportTicket::CLOSED ? now() : null,
            'last_activity_at' => now(),
        ]);

        return $this->ok($ticket->load(['user:id,name,email,mobile', 'messages'])->toApi(true, true));
    }

    /** DELETE /admin/support-tickets/{ticket} */
    public function destroy(SupportTicket $ticket): JsonResponse
    {
        $ticket->delete();

        return $this->ok(['deleted' => true]);
    }
}
