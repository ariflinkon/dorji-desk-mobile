<?php

namespace Tests\Feature;

use App\Models\Record;
use App\Support\Sums;
use App\Support\Tenant;
use Tests\TestCase;

/** The way of an order through the shop, and what follows from it. */
class WorkTest extends TestCase
{
    public function test_from_the_customer_to_the_delivery(): void
    {
        $shop = $this->shop();
        $owner = $this->owner($shop);
        $worker = $this->write($owner, 'worker', ['name' => 'Rahim', 'job' => 'karigar', 'pay' => 'piece', 'opening_dadon' => 500]);
        $tailor = $this->member($shop, 'karigar', ['worker_id' => $worker]);
        $ids = $this->order($shop, $owner);
        $this->write($owner, 'payment', ['type' => 'in', 'order_id' => $ids['order'], 'method' => 'bkash', 'amount' => 300]);
        $job = '11111111-1111-4111-8111-111111111111';
        $this->write($owner, 'item', ['stage' => 'sew', 'jobs' => [['id' => $job, 'worker_id' => $worker, 'job' => 'sew', 'rate' => 220]]], $ids['item']);
        // The tailor finishes it: the wage is written once and the garment moves on.
        $done = self::op('finish', ['job' => $job, 'done' => true], $ids['item']);
        $this->assertTrue($this->sync($tailor, [$done])->json('results.0.ok'));
        $again = $this->sync($tailor, [$done, self::op('finish', ['job' => $job, 'done' => true], $ids['item'])])->assertJsonPath('mine.wages.0.amount', 220);
        $this->assertCount(1, $again->json('mine.wages'));
        $this->assertSame('iron', $this->record($shop, $ids['item'])->get('stage'));
        $this->write($owner, 'wage', ['worker_id' => $worker, 'type' => 'khoraki', 'amount' => 100, 'method' => 'cash']);
        // The due: 800 less 300, and nothing after the rest came.
        $sums = fn () => Tenant::for($shop, fn () => Sums::order(Record::find($ids['order'])));
        $this->assertEquals(['total' => 800, 'paid' => 300, 'due' => 500], $sums());
        $this->write($owner, 'payment', ['type' => 'in', 'order_id' => $ids['order'], 'method' => 'cash', 'amount' => 500]);
        $this->assertEquals(0, $sums()['due']);
        $this->write($owner, 'item', ['stage' => 'done', 'delivered' => 1], $ids['item']);
        $this->write($owner, 'delivery', ['order_id' => $ids['order'], 'proof' => 'pin']);
        $this->write($owner, 'order', ['status' => 'delivered'], $ids['order']);
        $token = $this->record($shop, $ids['order'])->get('token');
        $page = $this->withHeaders(['X-Dorji' => '1'])->getJson("/api/p/track/$token")->assertOk()->assertJsonPath('status', 'delivered')->assertJsonPath('sums.due', 0);
        $this->assertStringNotContainsString('01812345678', $page->getContent());
        $this->assertStringNotContainsString('40.5', $page->getContent());
        $this->withHeaders(['X-Dorji' => '1'])->postJson("/api/p/track/$token", ['rating' => 5])->assertOk()->assertJsonPath('rating', 5);
        $this->withHeaders(['X-Dorji' => '1'])->getJson('/api/p/track/'.str_repeat('x', 24))->assertNotFound();
    }

    public function test_money_is_corrected_and_never_erased(): void
    {
        $shop = $this->shop();
        $owner = $this->owner($shop);
        $cashier = $this->member($shop, 'cashier');
        $ids = $this->order($shop, $owner);
        $pay = $this->write($cashier, 'payment', ['type' => 'in', 'order_id' => $ids['order'], 'method' => 'cash', 'amount' => 900]);
        $this->sync($owner, [self::op('payment', [], $pay, true)])->assertJsonPath('results.0.code', 'LEDGER');
        $this->sync($owner, [self::op('payment', ['amount' => 1], $pay)]);
        $this->assertEquals(900, $this->record($shop, $pay)->get('amount'));
        $this->write($cashier, 'payment', ['type' => 'fix', 'order_id' => $ids['order'], 'method' => 'cash', 'amount' => -800, 'fix_of' => $pay]);
        $this->assertEquals(700, Tenant::for($shop, fn () => Sums::order(Record::find($ids['order'])))['due']);
        $this->sync($owner, [self::op('order', [], $ids['order'], true)])->assertJsonPath('results.0.code', 'PAID');
        // The owner hears of it.
        $this->assertSame(1, Tenant::for($shop, fn () => Record::where('kind', 'notice')->count()));
    }

    public function test_cloth_leaves_the_stock_with_an_order_and_comes_back_when_it_is_cancelled(): void
    {
        $shop = $this->shop();
        $owner = $this->owner($shop);
        $cloth = $this->write($owner, 'stock', ['name' => 'Toray', 'type' => 'cloth', 'unit' => 'yard', 'cost' => 120]);
        $this->write($owner, 'stock_move', ['stock_id' => $cloth, 'type' => 'buy', 'qty' => 20, 'amount' => 2400]);
        $ids = $this->order($shop, $owner, ['uses' => [['stock_id' => $cloth, 'qty' => 2.5]]]);
        $left = fn (): float => Tenant::for($shop, fn () => (float) Record::where('kind', 'stock_move')->get()->sum(fn (Record $m) => $m->get('qty')));
        $this->assertSame(17.5, $left());
        $this->write($owner, 'order', ['status' => 'cancelled'], $ids['order']);
        $this->assertSame(20.0, $left());
    }

    public function test_when_the_package_has_ended_the_old_can_be_read_but_nothing_new_begins(): void
    {
        $shop = $this->shop();
        $owner = $this->owner($shop);
        $ids = $this->order($shop, $owner);
        $shop->update(['access' => ['status' => 'expired', 'ends_at' => now()->subMonth()->timestamp] + $shop->access]);
        $answer = $this->sync($owner, [self::op('order', ['customer_id' => $ids['customer'], 'memo' => 'A-2']), self::op('payment', ['type' => 'in', 'order_id' => $ids['order'], 'method' => 'cash', 'amount' => 100])]);
        $answer->assertJsonPath('results.0.code', 'PACKAGE_ENDED')->assertJsonPath('results.1.ok', true);
        $this->assertContains($ids['order'], array_column($answer->json('rows'), 'id'));
        $this->by($owner, 'GET', 'boot')->assertOk()->assertJsonPath('running', false);
    }

    public function test_the_showroom_shows_only_what_is_public_and_takes_a_booking(): void
    {
        $shop = $this->shop();
        $owner = $this->owner($shop);
        $this->withHeaders(['X-Dorji' => '1'])->getJson("/api/p/shop/$shop->slug")->assertNotFound();
        $this->write($owner, 'shop', ['public' => true], $shop->uuid);
        $this->write($owner, 'design', ['name' => 'Open', 'public' => true]);
        $this->write($owner, 'design', ['name' => 'Private']);
        $this->withHeaders(['X-Dorji' => '1'])->getJson("/api/p/shop/$shop->slug")->assertOk()->assertJsonCount(1, 'designs')->assertJsonPath('designs.0.name', 'Open');
        $book = ['name' => 'Salma', 'phone' => '০১৭১১১১১১১১', 'day' => '2026-12-28', 'time' => '17:30'];
        $this->withHeaders(['X-Dorji' => '1'])->postJson("/api/p/shop/$shop->slug", $book)->assertOk();
        $this->assertSame('01711111111', Tenant::for($shop, fn () => Record::where('kind', 'appointment')->sole()->get('phone')));
    }
}
