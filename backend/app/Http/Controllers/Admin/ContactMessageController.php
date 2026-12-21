<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\ContactController;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ContactDetailsRequest;
use App\Models\ContactMessage;
use App\Models\PlatformSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Super admin → Messages → Inquiries: Contact us messages from visitors (people not logged in),
 * and the details shown on the Contact page. Logged-in students' messages are support tickets (Queries).
 */
class ContactMessageController extends Controller
{
    /** GET /admin/contact-messages?status=new|replied|closed|all&search= */
    public function index(Request $request): JsonResponse
    {
        $v = $request->validate([
            'status' => ['nullable', Rule::in([...ContactMessage::STATUSES, 'all'])],
            'search' => ['nullable', 'string', 'max:100'],
        ]);
        $status = $v['status'] ?? 'new';
        $search = trim((string) ($v['search'] ?? ''));

        $items = ContactMessage::query()
            ->when($status !== 'all', fn ($q) => $q->where('status', $status))
            ->when($search !== '', function ($q) use ($search) {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $q->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('email', 'like', $like)->orWhere('phone', 'like', $like)->orWhere('message', 'like', $like));
            })
            ->latest('id')->limit(500)->get();

        return $this->ok([
            'counts' => ContactMessage::query()->select('status', DB::raw('COUNT(*) AS total'))->groupBy('status')->pluck('total', 'status'),
            'items' => $items->map(fn (ContactMessage $m) => $m->toApi())->all(),
        ]);
    }

    /** DELETE /admin/contact-messages/{message} */
    public function destroy(ContactMessage $message): JsonResponse
    {
        $message->delete();

        return $this->ok(['deleted' => true]);
    }

    /** PUT /admin/contact-messages/{message} { status } */
    public function update(Request $request, ContactMessage $message): JsonResponse
    {
        $status = $request->validate(['status' => ['required', Rule::in(ContactMessage::STATUSES)]])['status'];
        $message->update([
            'status' => $status,
            'replied_at' => $status === 'replied' ? ($message->replied_at ?? now()) : ($status === 'new' ? null : $message->replied_at),
        ]);

        return $this->ok($message->toApi());
    }

    /** GET /admin/contact-details */
    public function details(): JsonResponse
    {
        return $this->ok(ContactController::details());
    }

    /** PUT /admin/contact-details */
    public function updateDetails(ContactDetailsRequest $request): JsonResponse
    {
        $values = collect(ContactController::DETAIL_FIELDS)
            ->mapWithKeys(fn (string $f) => [$f => filled($request->validated($f)) ? trim((string) $request->validated($f)) : null])
            ->all();
        PlatformSetting::put(ContactController::DETAILS_KEY, $values, $request->user()->id);

        return $this->ok(ContactController::details());
    }
}
