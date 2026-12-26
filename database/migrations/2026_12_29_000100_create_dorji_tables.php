<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\QueryException;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

/**
 * Everything a tailor shop writes is one row in `records`, made on the device with its own UUID and carried here by the sync.
 * App\Support\Kinds says which kinds there are, what they hold, and who may read and write them.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('shops', function (Blueprint $t): void {
            $t->id();
            $t->uuid('uuid')->unique();
            $t->unsignedBigInteger('hub_user_id')->nullable()->unique();
            $t->string('name', 120);
            $t->string('slug', 60)->unique();
            $t->json('access')->nullable();
            $t->timestamp('access_checked_at')->nullable();
            $t->unsignedBigInteger('seq')->default(0);
            $t->timestamp('active_at')->nullable();
            $t->string('suspended_reason', 300)->nullable();
            $t->string('refer_code', 12)->unique();
            $t->unsignedBigInteger('referred_by')->nullable();
            $t->timestamp('referral_paid_at')->nullable();
            $t->timestamp('delete_at')->nullable();
            $t->timestamps();
        });
        Schema::create('members', function (Blueprint $t): void {
            $t->id();
            $t->foreignId('shop_id')->constrained();
            $t->uuid('branch_id')->nullable();
            $t->uuid('worker_id')->nullable();
            $t->unsignedBigInteger('hub_user_id')->nullable();
            $t->string('name', 80);
            $t->string('role', 12);
            $t->string('pin')->nullable();
            $t->unsignedTinyInteger('pin_misses')->default(0);
            $t->timestamp('pin_locked_until')->nullable();
            $t->boolean('is_active')->default(true);
            $t->timestamps();
        });
        Schema::create('devices', function (Blueprint $t): void {
            $t->id();
            $t->foreignId('shop_id')->constrained();
            $t->foreignId('member_id')->nullable()->constrained();
            $t->string('name', 80);
            $t->string('token', 64)->nullable()->unique();
            $t->string('join_code', 64)->nullable()->index();
            $t->timestamp('join_until')->nullable();
            $t->timestamp('seen_at')->nullable();
            $t->timestamps();
        });
        Schema::create('logins', function (Blueprint $t): void {
            $t->id();
            $t->foreignId('shop_id')->constrained();
            $t->foreignId('member_id')->constrained();
            $t->foreignId('device_id')->nullable()->constrained()->cascadeOnDelete();
            $t->string('token', 64)->unique();
            $t->string('agent', 190)->nullable();
            $t->timestamp('expires_at');
            $t->timestamp('seen_at')->nullable();
            $t->timestamps();
        });
        // Each phone or browser has letters of its own in front of its memo numbers, so two that are offline never write the same number.
        Schema::create('phones', function (Blueprint $t): void {
            $t->id();
            $t->foreignId('shop_id')->constrained();
            $t->uuid('uuid');
            $t->string('prefix', 4);
            $t->string('name', 80)->nullable();
            $t->timestamp('seen_at')->nullable();
            $t->unique(['shop_id', 'uuid']);
            $t->unique(['shop_id', 'prefix']);
        });
        Schema::create('records', function (Blueprint $t): void {
            $t->uuid('id')->primary();
            $t->foreignId('shop_id')->constrained();
            $t->string('kind', 16);
            $t->unsignedBigInteger('seq');
            $t->longText('data');
            $t->uuid('parent')->nullable();
            $t->uuid('branch_id')->nullable();
            $t->string('token', 40)->nullable()->unique();
            $t->date('day')->nullable();
            $t->boolean('removed')->default(false);
            $t->unsignedBigInteger('member_id')->nullable();
            $t->timestamps();
            $t->index(['shop_id', 'seq']);
            $t->index(['shop_id', 'kind', 'day']);
            $t->index(['shop_id', 'parent']);
        });
        // An answer that got lost on the way is asked for again. What was done once is not done twice.
        Schema::create('ops', function (Blueprint $t): void {
            $t->uuid('id')->primary();
            $t->foreignId('shop_id')->constrained();
            $t->timestamp('created_at')->index();
        });
        Schema::create('files', function (Blueprint $t): void {
            $t->uuid('id')->primary();
            $t->foreignId('shop_id')->constrained();
            $t->string('mime', 40);
            $t->unsignedInteger('bytes');
            $t->unsignedBigInteger('member_id')->nullable();
            $t->timestamps();
        });
        Schema::create('audits', function (Blueprint $t): void {
            $t->id();
            $t->foreignId('shop_id')->constrained();
            $t->unsignedBigInteger('member_id')->nullable();
            $t->string('who', 80);
            $t->string('act', 12);
            $t->string('kind', 16);
            $t->uuid('record_id')->nullable();
            $t->json('was')->nullable();
            $t->json('now')->nullable();
            $t->timestamp('created_at');
            $t->index(['shop_id', 'id']);
            $t->index(['shop_id', 'record_id']);
        });
        Schema::create('messages', function (Blueprint $t): void {
            $t->uuid('id')->primary();
            $t->foreignId('shop_id')->constrained();
            $t->string('channel', 10);
            $t->string('event', 20);
            $t->string('address', 190);
            $t->text('body');
            $t->unsignedSmallInteger('parts')->default(1);
            $t->unsignedInteger('cost')->default(0);
            $t->string('state', 10);
            $t->string('month', 7);
            $t->string('reason', 190)->nullable();
            $t->uuid('ref_id')->nullable();
            $t->timestamps();
            $t->index(['shop_id', 'channel', 'month']);
            $t->index('state');
            $t->unique(['ref_id', 'event', 'channel']);
        });
        Schema::create('platform_settings', function (Blueprint $t): void {
            $t->string('name', 40)->primary();
            $t->longText('value')->nullable();
            $t->timestamps();
        });
        $this->lock();
    }

    /** Money that was written stays as it was written. The sync refuses a change, and so does the database where the host allows triggers. */
    private function lock(): void
    {
        $sqlite = DB::getDriverName() === 'sqlite';
        $stop = $sqlite ? "SELECT RAISE(ABORT, 'append-only')" : "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'append-only'";
        $when = "OLD.kind IN ('payment', 'wage', 'stock_move') AND (NEW.data <> OLD.data OR NEW.removed <> OLD.removed)";
        try {
            DB::unprepared($sqlite ? "CREATE TRIGGER records_no_update BEFORE UPDATE ON records FOR EACH ROW WHEN $when BEGIN $stop; END" : "CREATE TRIGGER records_no_update BEFORE UPDATE ON records FOR EACH ROW BEGIN IF $when THEN $stop; END IF; END");
        } catch (QueryException $e) {
            Log::warning('The trigger was not made: '.$e->getMessage());
        }
    }

    public function down(): void
    {
        DB::unprepared('DROP TRIGGER IF EXISTS records_no_update');
        foreach (['platform_settings', 'messages', 'audits', 'files', 'ops', 'records', 'phones', 'logins', 'devices', 'members', 'shops'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
