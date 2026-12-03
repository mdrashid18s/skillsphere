<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Coupon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Super admin: discount codes for packages. */
class CouponController extends Controller
{
    /** GET /admin/coupons */
    public function index(): JsonResponse
    {
        return $this->ok(Coupon::query()->with('plan')->latest('id')->get()->map(fn (Coupon $c) => $c->toApi())->all());
    }

    /** POST /admin/coupons */
    public function store(Request $request): JsonResponse
    {
        $coupon = Coupon::query()->create($this->validated($request) + ['created_by' => $request->user()->id]);

        return $this->ok($coupon->load('plan')->toApi(), 201);
    }

    /** PUT /admin/coupons/{coupon} */
    public function update(Request $request, Coupon $coupon): JsonResponse
    {
        $coupon->update($this->validated($request, $coupon));

        return $this->ok($coupon->load('plan')->toApi());
    }

    /** PUT /admin/coupons/{coupon}/status { isActive: bool } */
    public function updateStatus(Request $request, Coupon $coupon): JsonResponse
    {
        $isActive = $request->validate(['isActive' => ['required', 'boolean']])['isActive'];
        $coupon->forceFill(['is_active' => $isActive])->save();

        return $this->ok(['id' => (string) $coupon->id, 'isActive' => (bool) $coupon->is_active]);
    }

    /** DELETE /admin/coupons/{coupon} — used coupons are switched off instead (kept on past packages). */
    public function destroy(Coupon $coupon): JsonResponse
    {
        if ($coupon->used_count > 0) {
            $coupon->update(['is_active' => false]);

            return $this->ok($coupon->load('plan')->toApi());
        }
        $coupon->delete();

        return response()->json(null, 204);
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, ?Coupon $coupon = null): array
    {
        $request->merge(['code' => strtoupper(trim((string) $request->input('code')))]);
        $v = $request->validate([
            'code' => ['required', 'string', 'min:3', 'max:40', 'regex:/^[A-Z0-9_-]+$/', Rule::unique('coupons', 'code')->ignore($coupon?->id)],
            'description' => ['nullable', 'string', 'max:255'],
            'type' => ['required', 'in:percent,flat'],
            'value' => ['required', 'integer', 'min:1', $request->input('type') === 'percent' ? 'max:100' : 'max:100000'],
            'planId' => ['nullable', 'integer', 'exists:plans,id'],
            'maxUses' => ['nullable', 'integer', 'min:1'],
            'maxUsesPerStudent' => ['nullable', 'integer', 'min:1', 'max:100'],
            'startsAt' => ['nullable', 'date'],
            'endsAt' => ['nullable', 'date', 'after_or_equal:startsAt'],
            'isActive' => ['nullable', 'boolean'],
        ], ['code.regex' => 'Use capital letters, numbers, - or _ only, e.g. NEET20.']);

        return [
            'code' => $v['code'],
            'description' => $v['description'] ?? null,
            'type' => $v['type'],
            'value' => $v['value'],
            'plan_id' => $v['planId'] ?? null,
            'max_uses' => $v['maxUses'] ?? null,
            'max_uses_per_student' => $v['maxUsesPerStudent'] ?? 1,
            'starts_at' => $v['startsAt'] ?? null,
            'ends_at' => $v['endsAt'] ?? null,
            'is_active' => $request->has('isActive') ? $request->boolean('isActive') : true,
        ];
    }
}
