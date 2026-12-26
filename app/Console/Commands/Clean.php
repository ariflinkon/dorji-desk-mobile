<?php

namespace App\Console\Commands;

use App\Models\Shop;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Every night: shops whose owner asked for it seven days ago, and what nobody needs any more. */
class Clean extends Command
{
    protected $signature = 'dorji:clean';

    protected $description = 'Deletes shops that asked for it, and old keys';

    public function handle(): int
    {
        foreach (Shop::whereNotNull('delete_at')->where('delete_at', '<', now())->get() as $shop) {
            DB::transaction(function () use ($shop): void {
                Shop::where('referred_by', $shop->id)->update(['referred_by' => null]);
                foreach (['logins', 'devices', 'members', 'phones', 'ops', 'records', 'files', 'audits', 'messages'] as $table) {
                    DB::table($table)->where('shop_id', $shop->id)->delete();
                }
                $shop->delete();
            });
            Storage::disk('local')->deleteDirectory("shops/$shop->id");
            $this->info("Shop $shop->id is deleted.");
        }
        DB::table('logins')->where('expires_at', '<', now())->delete();
        DB::table('ops')->where('created_at', '<', now()->subDays(90))->delete();
        DB::table('devices')->whereNull('token')->where('join_until', '<', now()->subDay())->delete();
        // Read notices of last season only make a new phone slow.
        DB::table('records')->where('kind', 'notice')->where('created_at', '<', now()->subDays(60))->delete();

        return self::SUCCESS;
    }
}
