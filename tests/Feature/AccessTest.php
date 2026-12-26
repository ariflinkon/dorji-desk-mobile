<?php

namespace Tests\Feature;

use App\Models\Record;
use App\Models\Shop;
use App\Services\Hub;
use App\Support\Tenant;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/** Who gets in, what each one sees, and that nothing counts twice. */
class AccessTest extends TestCase
{
    public function test_what_is_sent_twice_counts_once_and_a_second_phone_gets_it(): void
    {
        $shop = $this->shop();
        $owner = $this->owner($shop);
        $customer = (string) Str::uuid();
        $order = (string) Str::uuid();
        $ops = [self::op('customer', ['name' => 'Karim'], $customer), self::op('order', ['customer_id' => $customer, 'memo' => 'A-1', 'status' => 'open'], $order), self::op('item', ['order_id' => $order, 'name' => 'Shirt', 'price' => 500]),
            self::op('payment', ['type' => 'in', 'order_id' => $order, 'method' => 'cash', 'amount' => 200])];
        $this->sync($owner, $ops);
        // The answer was lost on the way, so the phone sends all of it once more.
        $this->sync($owner, $ops)->assertJsonPath('results.3.ok', true);
        $count = fn (string $kind): int => Tenant::for($shop, fn () => Record::where('kind', $kind)->count());
        $this->assertSame([1, 1, 1, 1], array_map($count, ['customer', 'order', 'item', 'payment']));
        $first = $this->sync($owner, []);
        $this->assertContains($order, array_column($first->json('rows'), 'id'));
        $this->sync($owner, [], $first->json('cursor'))->assertJsonCount(0, 'rows');
        // Two phones without internet never use the same letter for their memos.
        $letters = array_map(fn (string $phone) => $this->by($owner, 'GET', 'boot', [], ['X-Dorji-Phone' => $phone])->json('prefix'), [$a = (string) Str::uuid(), (string) Str::uuid(), $a]);
        $this->assertSame($letters[0], $letters[2]);
        $this->assertNotSame($letters[0], $letters[1]);
    }

    public function test_one_shop_never_reaches_into_another(): void
    {
        [$mine, $theirs] = [$this->shop(1), $this->shop(2)];
        [$me, $them] = [$this->owner($mine), $this->owner($theirs)];
        $ids = $this->order($theirs, $them);
        $photo = (string) Str::uuid();
        $this->by($them, 'POST', "files/$photo", ['file' => UploadedFile::fake()->image('a.jpg', 40, 40)])->assertOk();
        $seen = $this->sync($me, [])->json('rows');
        $this->assertSame([], array_intersect($ids, array_column($seen, 'id')) ?: []);
        $this->sync($me, [self::op('order', ['note' => 'x'], $ids['order'])])->assertJsonPath('results.0.ok', false);
        $this->sync($me, [self::op('order', [], $ids['order'], true)])->assertJsonPath('results.0.ok', false);
        $this->sync($me, [self::op('payment', ['type' => 'in', 'order_id' => $ids['order'], 'method' => 'cash', 'amount' => 5])])->assertJsonPath('results.0.ok', false);
        $this->by($me, 'GET', "files/$photo")->assertNotFound();
        $this->by($them, 'GET', "files/$photo")->assertOk();
        $this->by($me, 'GET', 'audits?record='.$ids['order'])->assertJsonCount(0, 'items');
        $this->by($me, 'POST', 'people/'.$them->id, ['name' => 'Mine now', 'role' => 'owner'])->assertNotFound();
        $this->assertNull($this->record($theirs, $ids['order'])->get('note'));
    }

    public function test_a_tailor_gets_own_work_but_no_phone_no_price_and_no_income(): void
    {
        $shop = $this->shop();
        $owner = $this->owner($shop);
        $worker = $this->write($owner, 'worker', ['name' => 'Rahim', 'job' => 'karigar']);
        $tailor = $this->member($shop, 'karigar', ['worker_id' => $worker]);
        $ids = $this->order($shop, $owner);
        $this->assertCount(0, $this->sync($tailor, [])->json('mine.work'));
        $this->write($owner, 'item', ['jobs' => [['id' => (string) Str::uuid(), 'worker_id' => $worker, 'job' => 'sew', 'rate' => 200]]], $ids['item']);
        $answer = $this->sync($tailor, []);
        $answer->assertJsonPath('mine.work.0.values.chest', 40.5)->assertJsonPath('mine.work.0.memo', 'A-1')->assertJsonMissingPath('rows');
        foreach (['01812345678', '800', 'Mirpur', '"price"', '"phone"', '"token"'] as $secret) {
            $this->assertStringNotContainsString($secret, $answer->getContent());
        }
        $boot = $this->by($tailor, 'GET', 'boot')->assertOk();
        $boot->assertJsonMissingPath('package')->assertJsonMissingPath('room');
        $this->sync($tailor, [self::op('item', ['price' => 1], $ids['item'])])->assertJsonPath('results.0.ok', false);
        $this->by($tailor, 'GET', 'people')->assertForbidden();
        // A cutting master sees the work of the shop, also without phones and prices.
        $cutter = $this->sync($this->member($shop, 'cutter'), []);
        foreach (['01812345678', '"price"', '"amount"', '"wages"'] as $secret) {
            $this->assertStringNotContainsString($secret, $cutter->getContent());
        }
        $this->assertStringContainsString('40.5', $cutter->getContent());
    }

    public function test_someone_of_one_branch_sees_only_that_branch(): void
    {
        $shop = $this->shop();
        $owner = $this->owner($shop);
        [$a, $b] = [$this->write($owner, 'branch', ['name' => 'A']), $this->write($owner, 'branch', ['name' => 'B'])];
        $manager = $this->member($shop, 'manager', ['branch_id' => $b]);
        $customer = $this->write($owner, 'customer', ['name' => 'Karim']);
        $of = fn (string $branch): string => $this->write($owner, 'order', ['customer_id' => $customer, 'memo' => "M-$branch", 'branch_id' => $branch]);
        [$there, $here] = [$of($a), $of($b)];
        $seen = collect($this->sync($manager, [])->json('rows'))->reject(fn (array $r) => $r['gone'] ?? false)->pluck('id');
        $this->assertTrue($seen->contains($here));
        $this->assertFalse($seen->contains($there));
        $this->sync($manager, [self::op('order', ['note' => 'x'], $there)])->assertJsonPath('results.0.ok', false);
    }

    public function test_a_phone_comes_in_with_a_code_and_a_pin(): void
    {
        $shop = $this->shop();
        $owner = $this->owner($shop);
        $cashier = $this->member($shop, 'cashier');
        $code = $this->by($owner, 'POST', 'devices', ['name' => 'Counter'])->assertOk()->json('code');
        $app = ['X-Dorji' => '1', 'X-Dorji-App' => '1'];
        $device = $this->withHeaders($app)->postJson('/api/join', ['code' => $code])->assertOk()->json('key');
        $this->withHeaders($app)->postJson('/api/join', ['code' => $code])->assertStatus(422);
        $this->withHeaders($app + ['X-Dorji-Device' => $device])->postJson('/api/pin', ['member_id' => $cashier->id, 'pin' => '9999'])->assertStatus(422);
        $key = $this->withHeaders($app + ['X-Dorji-Device' => $device])->postJson('/api/pin', ['member_id' => $cashier->id, 'pin' => '1234'])->assertOk()->json('key');
        $this->flushHeaders();
        $this->withHeaders($app + ['Authorization' => "Bearer $key"])->getJson('/api/boot')->assertOk()->assertJsonPath('me.role', 'cashier');
        $this->flushHeaders();
        $this->withHeaders(['X-Dorji' => '1'])->getJson('/api/boot')->assertUnauthorized();
    }

    public function test_the_owner_comes_in_with_the_geckox_account(): void
    {
        $shop = $this->shop(7);
        Http::fake(['hub.test/api/tools/geckox-dorji/session' => Http::response(['ok' => true, 'user' => ['id' => 7, 'name' => 'Owner 7'], 'access' => $shop->access])]);
        $to = $this->get('/login')->assertRedirect()->headers->get('Location');
        $this->assertStringStartsWith('https://hub.test/tools/geckox-dorji/open?state=', $to);
        parse_str((string) parse_url($to, PHP_URL_QUERY), $query);
        $this->get('/sso?state=wrong&code=abc')->assertRedirect('/login');
        $to = $this->get('/login')->headers->get('Location');
        parse_str((string) parse_url($to, PHP_URL_QUERY), $query);
        $this->get("/sso?state={$query['state']}&code=abc")->assertRedirect('/')->assertCookie('dorji_key');
    }

    /** @param array<string, mixed> $data */
    private function hub(string $path, array $data, ?string $signature = null): TestResponse
    {
        $body = json_encode((object) $data);
        $time = (string) time();

        return $this->call('POST', "/site/$path", [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_GX_TIMESTAMP' => $time, 'HTTP_X_GX_SIGNATURE' => $signature ?? Hub::signature('site-to-tool', "/site/$path", $time, $body)], $body);
    }

    public function test_the_website_opens_a_shop_and_sets_the_look_of_the_product(): void
    {
        $this->hub('setup', ['user' => ['id' => 9]], 'wrong')->assertUnauthorized();
        $this->hub('setup', ['user' => ['id' => 9, 'name' => 'Nasima', 'phone' => null]])->assertOk()->assertJsonPath('ready', false)->assertJsonPath('fields.2.optional', true);
        $this->hub('setup/save', ['user' => ['id' => 9, 'name' => 'Nasima', 'phone' => null], 'locale' => 'bn', 'answers' => ['company' => 'Nasima Ladies', 'type' => 'ladies', 'phone' => '01712345678', 'refer' => ''], 'access' => ['status' => 'active']])->assertOk();
        $shop = Shop::where('hub_user_id', 9)->sole();
        $this->assertSame(16, Tenant::for($shop, fn () => Record::where('kind', 'garment')->count()));
        $now = $this->hub('admin/branding', [])->assertOk();
        $this->assertSame(['google-sans', 'baloo-da-2'], [$now->json('font'), $now->json('font_en')]);
        foreach (['anek-bangla', 'hind-siliguri', 'noto-sans-bengali'] as $never) {
            $this->assertNotSame($never, $now->json('font'));
        }
        $this->hub('admin/branding/save', ['name' => 'নতুন নাম', 'name_en' => 'New name', 'main' => '#FFFF00'])->assertUnprocessable();
        $this->hub('admin/branding/save', ['name' => 'নতুন নাম', 'name_en' => 'New name', 'main' => '#7A2E68', 'accent' => '#F5B700', 'font' => 'mina', 'font_en' => 'galada', 'pictures' => ['icon' => base64_encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><script>x</script><path d="M0 0h4v4z"/></svg>')]])->assertOk();
        $brand = $this->by($this->owner($shop), 'GET', 'boot')->assertOk()->json('brand');
        $this->assertSame(['নতুন নাম', '#7A2E68', 'mina', 'galada'], [$brand['name'], strtoupper($brand['colours']['main']), $brand['fonts']['text'], $brand['fonts']['head']]);
        $icon = $this->get(parse_url($brand['pictures']['icon'], PHP_URL_PATH))->assertOk();
        $this->assertStringNotContainsString('script', $icon->getContent());
        $this->hub('admin/branding/back', [])->assertOk()->assertJsonPath('name_en', 'Dorji & Tailors');
        foreach (['overview', 'customers', 'settings', 'channels', 'report'] as $page) {
            $this->hub("admin/$page", [])->assertOk();
        }
        $this->hub('admin/customer', ['company' => $shop->id])->assertOk()->assertJsonPath('name', 'Nasima Ladies');
    }

    public function test_the_letters_of_a_shop_are_kept_and_go_back_to_the_default(): void
    {
        $shop = $this->shop();
        $owner = $this->owner($shop);
        $this->write($owner, 'shop', ['look' => ['text' => 'mina', 'head' => 'galada', 'size' => 'big']], $shop->uuid);
        $look = fn () => collect($this->sync($owner, [])->json('rows'))->firstWhere('kind', 'shop')['data']['look'] ?? null;
        $this->assertSame(['text' => 'mina', 'head' => 'galada', 'size' => 'big'], $look());
        $this->write($owner, 'shop', ['look' => null], $shop->uuid);
        $this->assertNull($look());
    }

    public function test_packages_say_where_it_runs(): void
    {
        $owner = $this->owner($this->shop(1, ['platforms' => ['android', 'ios']]));
        $this->by($owner, 'GET', 'boot')->assertJsonPath('place_ok', true);
        $this->by($owner, 'GET', 'boot', [], ['X-Dorji-App' => '0', 'User-Agent' => 'Mozilla/5.0 (Windows NT 10.0)'])->assertJsonPath('place_ok', false);
    }
}
