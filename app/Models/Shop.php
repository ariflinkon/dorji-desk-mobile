<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One tailor shop, the tenant of everything. What the owner types about it (address, stages, look) is the record of kind `shop`. */
class Shop extends Model
{
    protected $guarded = ['id'];

    protected $casts = ['access' => 'array', 'access_checked_at' => 'datetime', 'active_at' => 'datetime', 'referral_paid_at' => 'datetime', 'delete_at' => 'datetime'];

    public function isRunning(): bool
    {
        return $this->suspended_reason === null && in_array($this->access['status'] ?? null, ['active', 'grace'], true);
    }

    /** What the package allows. A missing number means nothing, null means no limit. */
    public function allows(string $what): mixed
    {
        $all = $this->access['entitlements'] ?? null;

        return is_array($all) && array_key_exists($what, $all) ? $all[$what] : 0;
    }

    /** The phone app needs the mobile package and a computer the cloud one. The browser of a phone will do for both. */
    public function runsOn(string $place): bool
    {
        $on = (array) ($this->allows('platforms') ?: []);
        [$mobile, $web] = [in_array('android', $on, true) || in_array('ios', $on, true), in_array('web', $on, true)];

        return match ($place) {
            'app' => $mobile, 'phone' => $mobile || $web, default => $web
        };
    }
}
