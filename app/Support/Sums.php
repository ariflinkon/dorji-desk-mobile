<?php

namespace App\Support;

use App\Models\Record;
use Illuminate\Support\Collection;

/** What an order comes to and what is still owed. The app reckons the same in ui/src/lib/calc.ts. */
class Sums
{
    /** @return array{total: float, paid: float, due: float} */
    public static function order(Record $order): array
    {
        /** @var Collection<int, Record> $parts */
        $parts = Record::where('parent', $order->id)->where('removed', false)->whereIn('kind', ['item', 'payment', 'trial', 'complaint'])->get();
        $of = fn (string $kind): Collection => $parts->where('kind', $kind);
        $total = $of('item')->sum(fn (Record $i): float => (float) $i->get('price', 0) * (float) $i->get('qty', 1) + (float) $i->get('extra', 0))
            + $of('trial')->sum(fn (Record $t): float => (float) $t->get('charge', 0)) - $of('complaint')->sum(fn (Record $c): float => (float) $c->get('amount', 0))
            + (float) $order->get('urgent', 0) - (float) $order->get('discount', 0);
        $total = $order->get('status') === 'cancelled' ? 0.0 : max(0, $total);
        $paid = $of('payment')->sum(fn (Record $p): float => match ($p->get('type')) {
            'in', 'fix' => (float) $p->get('amount'), 'refund' => -(float) $p->get('amount'), default => 0.0
        });

        return ['total' => round($total, 2), 'paid' => round($paid, 2), 'due' => round($total - $paid, 2)];
    }
}
