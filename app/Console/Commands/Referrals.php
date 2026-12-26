<?php

namespace App\Console\Commands;

use App\Models\Shop;
use App\Services\Hub;
use App\Services\Sync;
use App\Support\Platform;
use App\Support\Tenant;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Throwable;

/** When a shop that came with a code has bought its first package, both get a coupon of the website. */
class Referrals extends Command
{
    protected $signature = 'dorji:referrals';

    protected $description = 'Asks the website for the coupons of referrals';

    public function handle(Hub $hub, Sync $sync): int
    {
        $percent = (int) (Platform::get('settings')['referral_percent'] ?? 10);
        foreach ($percent > 0 ? Shop::whereNotNull('referred_by')->whereNull('referral_paid_at')->whereNotNull('hub_user_id')->get() : [] as $friend) {
            $from = Shop::whereNotNull('hub_user_id')->find($friend->referred_by);
            if ($from === null || ($friend->access['trial'] ?? true) || ($friend->access['status'] ?? null) !== 'active') {
                continue;
            }
            try {
                $codes = $hub->call('referral', ['from' => $from->hub_user_id, 'friend' => $friend->hub_user_id, 'percent' => $percent])['coupons'];
                $friend->update(['referral_paid_at' => now()]);
                foreach ([[$from, $codes['from']], [$friend, $codes['friend']]] as [$shop, $code]) {
                    Tenant::for($shop, fn () => $sync->notice("রেফারেলের ছাড় পেয়েছেন: {$percent}%। পরের প্যাকেজ কেনার সময় কুপন $code দিন।", "You have a referral discount of $percent%. Use the coupon $code with your next package."));
                }
            } catch (Throwable $e) {
                Log::warning('The coupons of a referral did not come: '.$e->getMessage());
            }
        }

        return self::SUCCESS;
    }
}
