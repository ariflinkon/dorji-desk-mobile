<?php

namespace App\Support;

use App\Models\Member;
use App\Models\Shop;
use Closure;
use LogicException;

/** The shop this request works for. Without one, nothing of any shop can be read (App\Models\Concerns\BelongsToShop). */
class Tenant
{
    private static ?Shop $shop = null;

    private static ?Member $member = null;

    public static function use(?Shop $shop, ?Member $member = null): void
    {
        [self::$shop, self::$member] = [$shop, $member];
    }

    /** Runs something for a shop and goes back to the one before. */
    public static function for(Shop $shop, Closure $work): mixed
    {
        $before = [self::$shop, self::$member];
        self::use($shop);
        try {
            return $work();
        } finally {
            [self::$shop, self::$member] = $before;
        }
    }

    public static function shop(): Shop
    {
        return self::$shop ?? throw new LogicException('No shop is chosen.');
    }

    public static function id(): int
    {
        return self::shop()->id;
    }

    public static function member(): ?Member
    {
        return self::$member;
    }
}
