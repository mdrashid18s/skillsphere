<?php

namespace App\Http\Controllers;

use App\Http\Requests\SupportReplyRequest;
use App\Http\Requests\SupportTicketRequest;
use App\Models\SupportTicket;
use App\Models\User;
use App\Notifications\SupportTicketReceived;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

/** Student portal → Messages: raise a support ticket, read the team's replies, write back or close it. */
class SupportTicketController extends Controller
{
    /** GET /support/tickets — the student's own tickets, latest activity first. */
    public function index(Request $request): JsonResponse
    {
        $tickets = SupportTicket::query()->whereBelongsTo($request->user())->with('messages')
            ->latest('last_activity_at')->latest('id')->get();

        return $this->ok($tickets->map(fn (SupportTicket $t) => $t->toApi())->all());
    }

    /** POST /support/tickets { category, subject, message } */
    public function store(SupportTicketRequest $request): JsonResponse
    {
        $ticket = self::raise($request->user(), $request->validated('category'), $request->validated('subject'), $request->validated('message'));

        return $this->ok($ticket->load('messages')->toApi(true), 201);
    }

    /** GET /support/tickets/{ticket} */
    public function show(Request $request, SupportTicket $ticket): JsonResponse
    {
        $this->ensureOwner($request, $ticket);

        return $this->ok($ticket->load('messages')->toApi(true));
    }

    /** POST /support/tickets/{ticket}/messages { body } — writing again re-opens a closed ticket. */
    public function reply(SupportReplyRequest $request, SupportTicket $ticket): JsonResponse
    {
        $this->ensureOwner($request, $ticket);
        $ticket->reply($request->user(), $request->validated('body'), false);
        Notification::send(self::admins(), new SupportTicketReceived($ticket, $request->validated('body'), false));

        return $this->ok($ticket->load('messages')->toApi(true));
    }

    /** POST /support/tickets/{ticket}/close — the student's problem is solved. */
    public function close(Request $request, SupportTicket $ticket): JsonResponse
    {
        $this->ensureOwner($request, $ticket);
        $ticket->update(['status' => SupportTicket::CLOSED, 'closed_at' => now(), 'last_activity_at' => now()]);

        return $this->ok($ticket->load('messages')->toApi(true));
    }

    /**
     * Creates a ticket with its first message and emails the super admins. Also used by the
     * Contact us form when a logged-in student sends it, so their message lands in their Messages.
     */
    public static function raise(User $student, string $category, string $subject, string $message): SupportTicket
    {
        $ticket = DB::transaction(function () use ($student, $category, $subject, $message) {
            $ticket = SupportTicket::query()->create([
                'user_id' => $student->id,
                'category' => $category,
                'subject' => $subject,
                'status' => SupportTicket::OPEN,
                'last_activity_at' => now(),
            ]);
            $ticket->messages()->create(['user_id' => $student->id, 'is_staff' => false, 'body' => trim($message)]);

            return $ticket;
        });
        Notification::send(self::admins(), new SupportTicketReceived($ticket, $message));

        return $ticket;
    }

    /** @return Collection<int, User> */
    private static function admins(): Collection
    {
        return User::query()->where('role', User::ROLE_SUPER_ADMIN)->get();
    }

    private function ensureOwner(Request $request, SupportTicket $ticket): void
    {
        abort_unless($ticket->user_id === $request->user()->id, 404);
    }
}
