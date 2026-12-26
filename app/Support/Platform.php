<?php

namespace App\Support;

use App\Models\PlatformSetting;
use App\Models\Shop;
use Illuminate\Support\Facades\Cache;

/** The settings of the product itself, made by a super admin in the admin of the shop: its name and logo, and the message channels. */
class Platform
{
    public const PICTURES = ['light', 'dark', 'icon', 'favicon', 'mail', 'app'];

    public const CHANNELS = ['whatsapp', 'sms', 'email', 'share'];

    /** @return array<string, mixed>|null */
    public static function get(string $name): ?array
    {
        return Cache::rememberForever("platform:$name", fn (): array => ['value' => PlatformSetting::find($name)?->value ? json_decode(PlatformSetting::find($name)->value, true) : null])['value'];
    }

    /** @param array<string, mixed>|null $value */
    public static function put(string $name, ?array $value): void
    {
        PlatformSetting::updateOrCreate(['name' => $name], ['value' => json_encode($value, JSON_UNESCAPED_UNICODE)]);
        Cache::forget("platform:$name");
    }

    /** @return array<string, mixed> */
    public static function brand(): array
    {
        return self::face(self::get('brand') ?? []);
    }

    /** What a page needs to wear the brand. `app` is the icon of a phone, always PNG: the admin of the shop draws it. @param array<string, mixed> $kept @return array<string, mixed> */
    public static function face(array $kept): array
    {
        $own = config('dorji.brand');
        $files = $kept['pictures'] ?? [];
        // Mail programs show no SVG, so a PNG logo serves for them too.
        $files['mail'] ??= str_ends_with((string) ($files['light'] ?? ''), '.png') ? $files['light'] : null;
        $main = $kept['main'] ?? $own['colours']['main'];
        $name = $kept['name'] ?? $own['name'];
        $english = $kept['name_en'] ?? $own['name_en'];

        return [
            'name' => $name, 'name_en' => $english, 'title' => $kept['title'] ?? $name, 'title_en' => $kept['title_en'] ?? $english,
            'pictures' => collect(self::PICTURES)->mapWithKeys(fn (string $key): array => [$key => isset($files[$key]) ? url('brand/'.$files[$key]) : null])->all() + ['mark' => url('mark/'.strtolower(ltrim($main, '#')).'.svg')],
            'colours' => ['main' => $main, 'accent' => $kept['accent'] ?? $own['colours']['accent'], 'deep' => isset($kept['main']) ? self::darker($main) : $own['colours']['deep']] + $own['colours'],
            'fonts' => ['text' => $kept['font'] ?? Look::TEXT, 'head' => $kept['font_en'] ?? Look::HEAD],
        ];
    }

    private static function darker(string $colour): string
    {
        return '#'.implode('', array_map(fn (string $part): string => sprintf('%02X', (int) round(hexdec($part) * 0.68)), str_split(ltrim($colour, '#'), 2)));
    }

    // ------------------------------------------------------------------ channels

    /** Sharing by hand is on for everybody. Everything automatic is off until a super admin switches it on. @return array<string, mixed> */
    public static function channels(): array
    {
        $kept = self::get('channels') ?? [];
        $channels = [];
        foreach (self::CHANNELS as $channel) {
            $share = $channel === 'share';
            $one = $kept[$channel] ?? [];
            $channels[$channel] = ['mode' => $one['mode'] ?? ($share ? 'on' : 'off'), 'cost' => (int) ($one['cost'] ?? ['sms' => 35, 'whatsapp' => 100][$channel] ?? 0), 'plans' => []];
            foreach (config('dorji.plans') as $plan) {
                $channels[$channel]['plans'][$plan] = ['on' => (bool) ($one['plans'][$plan]['on'] ?? $share), 'quota' => $one['plans'][$plan]['quota'] ?? null];
            }
        }

        return $channels;
    }

    /**
     * What this shop may use now, and how many a month. A channel that is not in the list does not exist for the shop.
     *
     * @return array<string, array{mode: string, quota: ?int, cost: int}>
     */
    public static function allowed(Shop $shop): array
    {
        $plan = $shop->access['plan'] ?? null;
        $allowed = [];
        foreach (self::channels() as $name => $channel) {
            if ($channel['mode'] !== 'off' && ($channel['plans'][$plan]['on'] ?? false)) {
                $allowed[$name] = ['mode' => $channel['mode'], 'quota' => $channel['plans'][$plan]['quota'], 'cost' => $channel['cost']];
            }
        }

        return $allowed;
    }
}
