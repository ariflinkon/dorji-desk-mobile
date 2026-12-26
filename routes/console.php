<?php

use Illuminate\Support\Facades\Schedule;

// All of this runs from the one master cron job of geckox.net (geckox-cron/apps.conf). Never add a cron job for it.
Schedule::command('dorji:messages')->everyMinute()->withoutOverlapping(10);
Schedule::command('dorji:referrals')->hourlyAt(20)->withoutOverlapping(30);
Schedule::command('dorji:morning')->dailyAt('08:00')->withoutOverlapping(60);
Schedule::command('dorji:clean')->dailyAt('02:30')->withoutOverlapping(60);
Schedule::command('dorji:backup')->dailyAt('03:25')->withoutOverlapping(120);
