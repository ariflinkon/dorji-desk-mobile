<?php

namespace App\Console\Commands;

use App\Models\Record;
use App\Models\Shop;
use App\Services\Hub;
use App\Services\Sync;
use App\Support\Tenant;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Throwable;

/** What the owner should know at eight in the morning. */
class Morning extends Command
{
    protected $signature = 'dorji:morning';

    protected $description = 'Tells owners about today, what is late, and a package that ends soon';

    public function handle(Sync $sync, Hub $hub): int
    {
        foreach (Shop::where('active_at', '>', now()->subDays(45))->get() as $shop) {
            try {
                $hub->refresh($shop);
                Tenant::for($shop, fn () => $this->tell($shop, $sync));
            } catch (Throwable $e) {
                Log::error($e);
            }
        }

        return self::SUCCESS;
    }

    private function tell(Shop $shop, Sync $sync): void
    {
        $bn = fn (int $n): string => strtr((string) $n, array_combine(range(0, 9), ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']));
        $open = Record::where(['kind' => 'order', 'removed' => false])->whereNotNull('day')->where('day', '<=', today()->addDay()->format('Y-m-d'))->get()->where(fn (Record $o): bool => $o->get('status', 'open') === 'open');
        [$today, $tomorrow] = [today()->format('Y-m-d'), today()->addDay()->format('Y-m-d')];
        [$now, $next, $late] = [$open->filter(fn (Record $o): bool => $o->get('due') === $today)->count(), $open->filter(fn (Record $o): bool => $o->get('due') === $tomorrow)->count(), $open->filter(fn (Record $o): bool => $o->get('due') < $today)->count()];
        if ($now + $next + $late > 0) {
            $sync->notice("আজ ডেলিভারি {$bn($now)}টি, আগামীকাল {$bn($next)}টি".($late ? ", দেরি হয়েছে {$bn($late)}টি" : ''), "$now deliveries today, $next tomorrow".($late ? ", $late late" : ''));
        }
        $left = isset($shop->access['ends_at']) ? (int) today()->diffInDays(date('Y-m-d', $shop->access['ends_at'])) : null;
        if ($shop->isRunning() && in_array($left, [7, 3, 1, 0], true)) {
            $sync->notice($left === 0 ? 'আজ প্যাকেজের শেষ দিন। নবায়ন করলে নতুন অর্ডার চালু থাকবে।' : "প্যাকেজ শেষ হতে {$bn($left)} দিন বাকি।", $left === 0 ? 'Your package ends today. Renew it to go on taking orders.' : "Your package ends in $left days.");
        }
    }
}
