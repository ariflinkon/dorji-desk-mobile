<?php

namespace App\Console\Commands;

use App\Services\Hub;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/** Run after every deploy, and whenever something seems wrong. It only reads. */
class Check extends Command
{
    protected $signature = 'dorji:check';

    protected $description = 'Looks whether the server, the locks and the accounts are in order';

    public function handle(Hub $hub): int
    {
        $locks = DB::getDriverName() === 'sqlite'
            ? DB::table('sqlite_master')->where('type', 'trigger')->where('name', 'like', '%_no_%')->count()
            : DB::table('information_schema.triggers')->where('trigger_schema', DB::getDatabaseName())->where('trigger_name', 'like', '%_no_%')->count();
        $cron = Cache::get('schedule:seen');

        $wrong = 0;
        foreach ([
            ['APP_KEY is set', filled(config('app.key')), 'Run: php artisan key:generate'],
            ['Errors are not shown to visitors', ! config('app.debug') || app()->environment('local', 'testing'), 'Set APP_DEBUG=false in .env'],
            ['The secret of the shop is set', $hub->ready(), 'Set the same DORJI_TOOL_SECRET in both .env files. Nobody can sign in as owner without it'],
            ['storage/ can be written', is_writable(storage_path('app')) && is_writable(storage_path('logs')), 'Give the web server the right to write in storage/'],
            ['The app is built', File::exists(public_path('build/manifest.json')), 'Run: npm ci && npm run build in ui/'],
            ['The database locks the ledgers', $locks >= 1, 'The host may refuse triggers; the app itself still refuses every change'],
            ['The fonts are there', count(glob(public_path('brand-fonts/*.woff2')) ?: []) >= 40, 'Run: node fonts.mjs in ui/'],
            ['The minute job runs', $cron !== null && $cron > time() - 600, 'Add the line of docs/deploy-bn.md to geckox-cron/apps.conf; it shows here after a minute'],
        ] as [$what, $good, $help]) {
            $good ? $this->components->twoColumnDetail($what, '<fg=green>OK</>') : $this->components->twoColumnDetail($what, '<fg=red>LOOK</>');
            $good || $this->line("    $help");
            $wrong += $good ? 0 : 1;
        }

        return $wrong === 0 ? self::SUCCESS : self::FAILURE;
    }
}
