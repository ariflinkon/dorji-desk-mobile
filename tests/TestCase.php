<?php

namespace Tests;

use App\Models\Member;
use App\Models\Record;
use App\Models\Shop;
use App\Services\Doors;
use App\Services\Setup;
use App\Support\Tenant;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    protected const TODAY = '2026-12-26';

    /** @var array<int, string> */
    private array $keys = [];

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow(Carbon::parse(self::TODAY.' 12:00:00'));
        Cache::flush();
        Storage::fake('local');
        Http::preventStrayRequests();
    }

    protected function tearDown(): void
    {
        Tenant::use(null);
        parent::tearDown();
    }

    /** @param array<string, mixed> $rights */
    protected function shop(int $user = 1, array $rights = [], string $status = 'active'): Shop
    {
        return app(Setup::class)->open("Shop $user", 'both', ['id' => $user, 'name' => "Owner $user"], '01712345678', ['access' => ['license' => "LIC-$user", 'plan' => 'both', 'plan_name' => 'Both', 'trial' => false, 'status' => $status, 'ends_at' => now()->addYear()->timestamp,
            'entitlements' => $rights + ['max_users' => 15, 'max_branches' => 5, 'storage_gb' => 15, 'orders_month' => null, 'showroom' => true, 'bulk' => true, 'stock' => true, 'platforms' => ['android', 'ios', 'web']]], 'access_checked_at' => now()]);
    }

    protected function owner(Shop $shop): Member
    {
        return Tenant::for($shop, fn () => Member::where('role', 'owner')->sole());
    }

    /** @param array<string, mixed> $more */
    protected function member(Shop $shop, string $role, array $more = []): Member
    {
        return Tenant::for($shop, fn () => Member::create($more + ['name' => ucfirst($role), 'role' => $role, 'pin' => Hash::make('1234'), 'is_active' => true]));
    }

    /** @param array<string, mixed> $data @param array<string, string> $headers */
    protected function by(Member $member, string $method, string $path, array $data = [], array $headers = []): TestResponse
    {
        $this->keys[$member->id] ??= Tenant::for(Shop::find($member->shop_id), fn () => app(Doors::class)->open($member, Request::create('/')))[1];
        $answer = $this->withHeaders($headers + ['X-Dorji' => '1', 'X-Dorji-App' => '1', 'Authorization' => 'Bearer '.$this->keys[$member->id]])->json($method, "/api/$path", $data);
        $this->flushHeaders();
        Tenant::use(null);

        return $answer;
    }

    /** @param array<string, mixed> $data @return array<string, mixed> */
    protected static function op(string $kind, array $data, ?string $id = null, bool $remove = false): array
    {
        return ['op' => (string) Str::uuid(), 'kind' => $kind, 'id' => $id ?? (string) Str::uuid(), 'at' => now()->toIso8601String()] + ($remove ? ['remove' => true] : ['data' => $data]);
    }

    /** @param list<array<string, mixed>> $ops */
    protected function sync(Member $by, array $ops, int $cursor = 0): TestResponse
    {
        return $this->by($by, 'POST', 'sync', ['cursor' => $cursor, 'ops' => $ops])->assertOk();
    }

    /** Writes one thing and says its id. @param array<string, mixed> $data */
    protected function write(Member $by, string $kind, array $data, ?string $id = null): string
    {
        $op = self::op($kind, $data, $id);
        $result = $this->sync($by, [$op])->json('results.0');
        $this->assertTrue($result['ok'], json_encode($result, JSON_UNESCAPED_UNICODE));

        return $op['id'];
    }

    protected function record(Shop $shop, string $id): Record
    {
        return Tenant::for($shop, fn () => Record::findOrFail($id));
    }

    /** A customer with measures and an order of one shirt for ৳800. @return array<string, string> */
    protected function order(Shop $shop, Member $by, array $item = []): array
    {
        $garment = Tenant::for($shop, fn () => Record::where('kind', 'garment')->get()->first(fn (Record $g) => $g->get('code') === 'shirt'));
        $customer = $this->write($by, 'customer', ['name' => 'Karim', 'phone' => '01812345678', 'address' => 'Mirpur']);
        $person = $this->write($by, 'person', ['customer_id' => $customer, 'name' => 'Karim']);
        $measure = $this->write($by, 'measure', ['person_id' => $person, 'customer_id' => $customer, 'garment_id' => $garment->id, 'values' => ['chest' => 40.5, 'length' => 29], 'unit' => 'inch']);
        $order = $this->write($by, 'order', ['customer_id' => $customer, 'memo' => 'A-1', 'type' => 'new', 'status' => 'open', 'due' => '2026-12-30', 'token' => Str::random(24), 'pin' => '4321']);
        $one = $this->write($by, 'item', $item + ['order_id' => $order, 'person_id' => $person, 'garment_id' => $garment->id, 'measure_id' => $measure, 'name' => 'শার্ট', 'group' => 'gents', 'qty' => 1, 'price' => 800, 'values' => ['chest' => 40.5, 'length' => 29], 'stage' => 'new']);

        return compact('customer', 'person', 'measure', 'order') + ['item' => $one, 'garment' => $garment->id];
    }
}
