<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\Refused;
use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Models\Message;
use App\Models\Phone;
use App\Models\Shop;
use App\Services\Doors;
use App\Services\Hub;
use App\Support\Kinds;
use App\Support\Platform;
use App\Support\Tenant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Who is here, what the app needs to start, and the PIN door. */
class SessionController extends Controller
{
    public function __construct(private readonly Doors $doors, private readonly Hub $hub) {}

    /** For the door: the brand, and the people of this device when it is known. */
    public function door(Request $request): JsonResponse
    {
        $device = $this->doors->device($request);

        return response()->json(['brand' => Platform::brand(), 'device' => $device ? self::known($device) : null]);
    }

    /** @return array<string, mixed> */
    private static function known(Device $device): array
    {
        return ['name' => $device->name, 'shop' => Tenant::shop()->name, 'people' => Doors::people($device)];
    }

    /** Lets this device in with the code the owner made. */
    public function join(Request $request): JsonResponse
    {
        $data = $request->validate(['code' => 'required|string|max:40']);
        $device = Device::withoutGlobalScopes()->where('join_code', Doors::hash(strtoupper(trim($data['code']))))->where('join_until', '>', now())->first()
            ?? throw new Refused('JOIN', 'কোডটি ঠিক নেই বা মেয়াদ শেষ। মালিকের কাছ থেকে নতুন কোড নিন।', 'The code is wrong or too old. Ask the owner for a new one.');
        Tenant::use(Shop::findOrFail($device->shop_id));
        $key = Str::random(48);
        $device->update(['token' => Doors::hash($key), 'join_code' => null, 'join_until' => null, 'seen_at' => now()]);

        return $this->withKey($request, Doors::DEVICE, $key, 60 * 24 * 365, ['device' => self::known($device)]);
    }

    public function pin(Request $request): JsonResponse
    {
        $device = $this->doors->device($request) ?? throw new Refused('DEVICE', 'এই ফোন এখনো যুক্ত করা হয়নি।', 'This phone has not been let in yet.', 401);
        $data = $request->validate(['member_id' => 'required|integer', 'pin' => 'required|digits_between:4,6']);
        $member = $this->doors->pin($device, $data['member_id'], $data['pin']);
        [, $key] = $this->doors->open($member, $request, $device);

        return $this->withKey($request, Doors::KEY, $key, 60 * 24 * 30, ['ok' => true]);
    }

    /** The phone app comes back from the browser with its code. Only the app gets keys this way, never a browser. */
    public function enter(Request $request): JsonResponse
    {
        abort_unless($request->header('X-Dorji-App') === '1', 404);
        $data = $request->validate(['code' => 'required|string|size:48', 'secret' => 'required|string|between:43,128']);
        [, $key] = $this->doors->open($this->doors->redeem($data['code'], $data['secret']), $request);

        return $this->withKey($request, Doors::KEY, $key, 60 * 24 * 30, ['ok' => true]);
    }

    public function leave(Request $request): JsonResponse
    {
        $member = Tenant::member();
        $request->attributes->get('login')->delete();
        Cookie::queue(Cookie::forget(Doors::KEY, $this->path()));

        // Somebody who came with the GeckoX account is signed out there too, or one click would open the shop again.
        return response()->json(['next' => $member->hub_user_id && $this->hub->ready() && $request->attributes->get('login')->device_id === null ? $this->hub->closeUrl($member->hub_user_id) : null]);
    }

    /** Who this is and what the package allows. The records come with the sync. */
    public function boot(Request $request): JsonResponse
    {
        [$shop, $member] = [Tenant::shop(), Tenant::member()];
        $access = $shop->access ?? [];
        $most = $shop->allows('storage_gb');
        $all = [
            'me' => ['id' => $member->id, 'name' => $member->name, 'role' => $member->role, 'branch_id' => $member->branch_id, 'by_pin' => $request->attributes->get('login')->device_id !== null],
            'brand' => Platform::brand(), 'shop' => ['id' => $shop->uuid, 'slug' => $shop->slug], 'running' => $shop->isRunning(), 'place_ok' => $shop->runsOn(self::place($request)), 'ends_at' => $access['ends_at'] ?? null,
            'support' => Platform::get('settings')['support_whatsapp'] ?? null, 'share' => isset(Platform::allowed($shop)['share']),
        ];
        if ($member->role === 'karigar') {
            return response()->json($all);
        }
        $all += ['prefix' => $this->prefix($request), 'may' => ['stock' => (bool) $shop->allows('stock'), 'bulk' => (bool) $shop->allows('bulk'), 'showroom' => (bool) $shop->allows('showroom')], 'room' => ['used' => (int) DB::table('files')->where('shop_id', $shop->id)->sum('bytes'), 'most' => $most === null ? null : (int) ($most * 1073741824)]];
        if ($member->role === 'owner') {
            $allowed = Platform::allowed($shop);
            $all += ['package' => ['name' => $access['plan_name'] ?? null, 'trial' => $access['trial'] ?? false, 'status' => $access['status'] ?? null, 'ends_at' => $access['ends_at'] ?? null, 'url' => $this->hub->page('plans'), 'account' => $this->hub->url('account')],
                'refer' => ['code' => $shop->refer_code, 'percent' => (int) (Platform::get('settings')['referral_percent'] ?? 10), 'friends' => Shop::where('referred_by', $shop->id)->count(), 'bought' => Shop::where('referred_by', $shop->id)->whereNotNull('referral_paid_at')->count()],
                'suspended' => $shop->suspended_reason, 'delete_at' => $shop->delete_at?->toIso8601String()];
            // Only a shop that has an automatic channel hears that there are any.
            $auto = array_diff_key($allowed, ['share' => 1, 'email' => 1]);
            $auto && $all['auto'] = array_map(fn (string $name): array => ['name' => $name, 'quota' => $allowed[$name]['quota'], 'used' => Message::where(['channel' => $name, 'month' => now()->format('Y-m')])->whereNotIn('state', ['failed', 'test'])->count()], array_keys($auto));
        }

        return response()->json($all);
    }

    /** The app, the browser of a phone, or a computer. */
    private static function place(Request $request): string
    {
        return $request->header('X-Dorji-App') === '1' ? 'app' : (preg_match('/Mobi|Android|iPhone/i', (string) $request->userAgent()) ? 'phone' : 'web');
    }

    private function prefix(Request $request): ?string
    {
        $uuid = (string) $request->header('X-Dorji-Phone');
        if (! Kinds::isId($uuid)) {
            return null;
        }

        return DB::transaction(function () use ($uuid, $request): string {
            Shop::whereKey(Tenant::id())->lockForUpdate()->first();
            $phone = Phone::firstWhere('uuid', $uuid) ?? new Phone(['uuid' => $uuid, 'prefix' => Phone::letters(Phone::count())]);
            $phone->fill(['name' => Str::limit((string) $request->userAgent(), 76), 'seen_at' => now()])->save();

            return $phone->prefix;
        });
    }

    /** A phone app keeps the key itself; a browser gets a cookie that scripts cannot read. @param array<string, mixed> $body */
    private function withKey(Request $request, string $name, string $key, int $minutes, array $body): JsonResponse
    {
        if ($request->header('X-Dorji-App') === '1') {
            return response()->json($body + ['key' => $key]);
        }

        return response()->json($body)->withCookie(cookie($name, $key, $minutes, $this->path(), null, null, true, false, 'lax'));
    }

    private function path(): string
    {
        return parse_url((string) config('app.url'), PHP_URL_PATH) ?: '/';
    }
}
