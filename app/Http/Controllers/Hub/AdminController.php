<?php

namespace App\Http\Controllers\Hub;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Models\Record;
use App\Models\Shop;
use App\Services\Hub;
use App\Support\Phone;
use App\Support\Platform;
use App\Support\Tenant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** The other pages of the admin of the website: overview, customers and settings. It never shows the customers or the money of a shop. */
class AdminController extends Controller
{
    private static function state(Shop $s): string
    {
        return match (true) {
            $s->suspended_reason !== null => 'suspended',
            ($s->access['status'] ?? null) === 'grace' => 'grace',
            ($s->access['status'] ?? null) === 'active' => ($s->access['trial'] ?? false) ? 'trial' : 'active',
            default => 'read_only',
        };
    }

    public function overview(): JsonResponse
    {
        $all = Shop::whereNotNull('hub_user_id')->get();
        $since = today()->subDays(13);
        $of = fn ($query) => $query->where('created_at', '>=', $since)->selectRaw('date(created_at) as day, count(*) as n')->groupByRaw('date(created_at)')->pluck('n', 'day');
        [$new, $orders] = [$of(DB::table('shops')), $of(DB::table('records')->where('kind', 'order'))];
        $active = $all->filter(fn (Shop $s): bool => (bool) $s->active_at?->gt(now()->subDays(7)))->count();
        $failed = DB::table('messages')->where('state', 'failed')->where('created_at', '>=', now()->subDay())->count();
        $leaving = $all->whereNotNull('delete_at')->count();

        return response()->json(['states' => $all->countBy(fn (Shop $s): string => self::state($s)), 'facts' => [
            ['Shops', $all->count(), "$active opened it in the last 7 days", null], ['Orders today', DB::table('records')->where('kind', 'order')->where('created_at', '>=', today())->count(), null, null],
            ['Tailors who sign in', DB::table('members')->where('role', 'karigar')->where('is_active', true)->count(), null, null], ['Came by a referral', $all->whereNotNull('referred_by')->count(), $all->whereNotNull('referral_paid_at')->count().' of them bought', null],
            ['Pictures and voice notes', round(DB::table('files')->sum('bytes') / 1048576).' MB', null, null],
        ], 'daily' => ['columns' => ['Day', 'New shops', 'Orders'], 'rows' => collect(range(13, 0))->map(fn (int $n): array => [$day = today()->subDays($n)->format('Y-m-d'), (int) ($new[$day] ?? 0), (int) ($orders[$day] ?? 0)])->all()],
            'missing' => blank(Platform::get('settings')['support_whatsapp'] ?? null) ? ['No WhatsApp number of the support yet. Shops see none under Help. Add it in Settings.'] : [],
            'alarms' => array_values(array_filter([$failed ? "$failed messages could not be sent since yesterday." : null, $leaving ? "$leaving shops asked to be deleted." : null]))]);
    }

    // ------------------------------------------------------------------ customers

    public function customers(Request $request): JsonResponse
    {
        $data = $request->validate(['search' => 'nullable|string|max:100', 'state' => 'nullable|in:trial,active,grace,read_only,suspended', 'page' => 'nullable|integer|min:1', 'per_page' => 'nullable|integer|between:1,100']);
        $all = Shop::whereNotNull('hub_user_id')->when($data['search'] ?? null, function ($q, string $text): void {
            $like = '%'.addcslashes($text, '%_\\').'%';
            $q->where(fn ($q) => $q->where('name', 'like', $like)->orWhere('access', 'like', $like)->when(ctype_digit($text), fn ($q) => $q->orWhere('hub_user_id', $text)));
        })->orderByDesc('id')->get()->when($data['state'] ?? null, fn ($c, $state) => $c->filter(fn (Shop $s): bool => self::state($s) === $state));

        return response()->json(['total' => $all->count(), 'items' => $all->forPage($data['page'] ?? 1, $data['per_page'] ?? 25)->map(self::one(...))->values()]);
    }

    /** @return array<string, mixed> */
    private static function one(Shop $s): array
    {
        return Tenant::for($s, function () use ($s): array {
            $used = fn (int $n, mixed $most): array => ['used' => $n, 'limit' => $most === null ? null : (int) $most, 'warn' => $most !== null && $n >= $most * 0.8, 'full' => $most !== null && $n >= $most];
            $room = $s->allows('storage_gb');
            $ends = $s->access['ends_at'] ?? null;

            return ['id' => $s->id, 'name' => $s->name, 'owner' => ['name' => DB::table('members')->where('shop_id', $s->id)->where('role', 'owner')->value('name'), 'geckox_id' => $s->hub_user_id], 'state' => self::state($s), 'suspended_reason' => $s->suspended_reason, 'delete_requested_at' => $s->delete_at?->subDays(7)->toIso8601String(),
                'plan_name' => $s->access['plan_name'] ?? null, 'license' => $s->access['license'] ?? null, 'ends_at' => $ends ? date('c', $ends) : null, 'last_active_at' => $s->active_at?->toIso8601String(), 'support_until' => null,
                'usage' => ['orders' => $used(Record::where('kind', 'order')->where('created_at', '>=', now()->startOfMonth())->count(), $s->allows('orders_month') ?: null), 'staff' => $used(DB::table('members')->where('shop_id', $s->id)->where('is_active', true)->count(), $s->allows('max_users')),
                    'branches' => $used(Record::where(['kind' => 'branch', 'removed' => false])->count(), $s->allows('max_branches')), 'storage_mb' => $used((int) round(DB::table('files')->where('shop_id', $s->id)->sum('bytes') / 1048576), $room === null ? null : $room * 1024)]];
        });
    }

    private static function find(Request $request): Shop
    {
        return Shop::findOrFail($request->validate(['company' => 'required|integer'])['company']);
    }

    public function customer(Request $request): JsonResponse
    {
        $s = self::find($request);

        return response()->json(self::one($s) + ['checked_at' => $s->access_checked_at?->toIso8601String(), 'created_at' => $s->created_at->toIso8601String(), 'devices' => Tenant::for($s, fn () => Device::with('member')->whereNotNull('token')->orderByDesc('seen_at')->get()
            ->map(fn (Device $d): array => ['id' => $d->id, 'name' => $d->name, 'platform' => $d->member_id ? 'one person' : 'shop', 'app_version' => '', 'user' => ['name' => $d->member?->name ?? 'everybody'], 'last_seen_at' => $d->seen_at?->toIso8601String()])->all())]);
    }

    public function recheck(Request $request, Hub $hub): JsonResponse
    {
        $s = self::find($request);
        $s->update(['access_checked_at' => null]);
        $hub->refresh($s);

        return response()->json(self::one($s->fresh()));
    }

    /** Everything stays readable for them; only new orders stop. */
    public function suspend(Request $request): JsonResponse
    {
        $s = self::find($request);
        $data = $request->validate(['suspend' => 'required|boolean', 'reason' => 'nullable|string|max:300']);
        $s->update(['suspended_reason' => $data['suspend'] ? ($data['reason'] ?? 'Suspended') : null]);

        return response()->json(self::one($s));
    }

    // ------------------------------------------------------------------ settings

    public function settings(): JsonResponse
    {
        $kept = Platform::get('settings') ?? [];

        return response()->json(['providers' => (object) [], 'settings' => ['support_whatsapp' => $kept['support_whatsapp'] ?? null, 'referral_percent' => $kept['referral_percent'] ?? 10]]);
    }

    public function saveSettings(Request $request): JsonResponse
    {
        $sent = $request->validate(['settings' => 'required|array', 'settings.support_whatsapp' => 'nullable|string|max:20', 'settings.referral_percent' => 'nullable|integer|between:0,50'])['settings'];
        $phone = Phone::clean($sent['support_whatsapp'] ?? null);
        filled($sent['support_whatsapp'] ?? null) && $phone === null && throw ValidationException::withMessages(['settings.support_whatsapp' => 'Enter a mobile number of Bangladesh with 11 digits.']);
        Platform::put('settings', ['support_whatsapp' => $phone, 'referral_percent' => (int) ($sent['referral_percent'] ?? 0)]);

        return $this->settings();
    }
}
