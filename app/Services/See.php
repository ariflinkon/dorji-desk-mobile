<?php

namespace App\Services;

use App\Models\Member;
use App\Models\Record;
use App\Support\Kinds;
use App\Support\Tenant;
use Illuminate\Support\Collection;

/** What a person may see. Every record leaves the server through here, so what is hidden is never sent at all. */
class See
{
    /** Kinds that belong to a branch. Someone of one branch gets only those of it, and work that was sent to it. */
    private const OF_BRANCH = ['order', 'item', 'payment', 'expense', 'closing', 'worker', 'attendance', 'wage', 'vendor_job', 'trial', 'complaint', 'delivery', 'reminder', 'bulk_person', 'stock_move'];

    /**
     * Everything that changed after `cursor`. What the person may not see any more is named only by its id, so the device forgets it.
     *
     * @return array{rows: list<array<string, mixed>>, cursor: int, more: bool}
     */
    public static function since(Member $member, int $cursor, int $most = 800): array
    {
        $rows = Record::where('seq', '>', $cursor)->orderBy('seq')->limit($most)->get();
        $kinds = array_flip(Kinds::readable($member->role));

        return [
            'rows' => $rows->map(fn (Record $r): ?array => match (true) {
                ! isset($kinds[$r->kind]) => null,
                $r->removed || ! self::here($member, $r) => ['id' => $r->id, 'kind' => $r->kind, 'gone' => true],
                default => self::row($r, $member->role),
            })->filter()->values()->all(),
            'cursor' => $rows->last()?->seq ?? $cursor, 'more' => $rows->count() === $most,
        ];
    }

    public static function here(Member $member, Record $r): bool
    {
        return $member->role === 'owner' || $member->branch_id === null || ! in_array($r->kind, self::OF_BRANCH, true) || $r->branch_id === null || $r->branch_id === $member->branch_id || $r->get('work_branch') === $member->branch_id
            || ($r->kind === 'order' && Record::where('parent', $r->id)->where('kind', 'item')->where('data', 'like', '%"work_branch":"'.$member->branch_id.'"%')->exists());
    }

    /** @return array<string, mixed> */
    public static function row(Record $r, string $role): array
    {
        $data = array_diff_key($r->data, array_flip(Kinds::hidden($r->kind, $role)));
        if ($r->kind === 'item' && in_array($role, ['cutter', 'karigar'], true)) {
            $data['jobs'] = array_map(fn (array $j): array => array_diff_key($j, ['rate' => 1]), $data['jobs'] ?? []);
        }

        return ['id' => $r->id, 'kind' => $r->kind, 'seq' => $r->seq, 'data' => $data ?: (object) []];
    }

    /**
     * All that a tailor gets: own work with measures and pictures, own earnings and debt. No phone of a customer, no price, no income of the shop.
     *
     * @return array<string, mixed>
     */
    public static function mine(Member $member): array
    {
        $worker = $member->worker_id === null ? null : Record::where('kind', 'worker')->where('removed', false)->find($member->worker_id);
        if ($worker === null) {
            return ['worker' => null, 'work' => [], 'wages' => [], 'shop' => null];
        }
        $wages = Record::where(['kind' => 'wage', 'parent' => $worker->id, 'removed' => false])->orderBy('created_at')->get();
        $items = self::workOf($worker->id)->reject(fn (Record $i): bool => $i->get('stage') === 'done' && $i->updated_at->lt(now()->subDays(30)));
        $orders = Record::where('kind', 'order')->whereIn('id', $items->pluck('parent')->unique())->get()->keyBy('id');
        $people = Record::whereIn('kind', ['customer', 'person'])->whereIn('id', $items->map(fn (Record $i) => $i->get('person_id'))->filter()->unique())->get()->keyBy('id');
        $designs = Record::where('kind', 'design')->whereIn('id', $items->flatMap(fn (Record $i): array => $i->get('designs') ?? [])->unique())->get()->keyBy('id');
        $garments = Record::where('kind', 'garment')->whereIn('id', $items->map(fn (Record $i) => $i->get('garment_id'))->filter()->unique())->get()->keyBy('id');

        return [
            'worker' => ['id' => $worker->id, 'name' => $worker->get('name'), 'job' => $worker->get('job'), 'opening_due' => (float) $worker->get('opening_due', 0), 'opening_dadon' => (float) $worker->get('opening_dadon', 0)],
            'work' => $items->filter(fn (Record $i): bool => isset($orders[$i->parent]) && ! $orders[$i->parent]->removed && $orders[$i->parent]->get('status') !== 'cancelled')->map(function (Record $i) use ($orders, $people, $designs, $garments, $worker): array {
                $o = $orders[$i->parent];

                return array_intersect_key($i->data, array_flip(['name', 'group', 'qty', 'values', 'styles', 'unit', 'design_note', 'draws', 'photos', 'stage', 'cloth', 'shelf', 'size'])) + [
                    'id' => $i->id, 'memo' => $o->get('memo'), 'due' => $o->get('due'), 'trial' => $o->get('trial'), 'note' => $o->get('note'), 'voice' => $o->get('voice'), 'order_photos' => $o->get('photos') ?? [],
                    'for' => ($people[$i->get('person_id')] ?? null)?->get('name'), 'fields' => ($garments[$i->get('garment_id')] ?? null)?->get('fields'), 'shape' => ($garments[$i->get('garment_id')] ?? null)?->get('shape'),
                    'designs' => array_values(array_map(fn (Record $d): array => ['name' => $d->get('name'), 'draw' => $d->get('draw'), 'photos' => $d->get('photos') ?? []], array_intersect_key($designs->all(), array_flip($i->get('designs') ?? [])))),
                    'jobs' => array_values(array_filter($i->get('jobs') ?? [], fn (array $j): bool => ($j['worker_id'] ?? null) === $worker->id)),
                ];
            })->values()->all(),
            'wages' => $wages->map(fn (Record $w): array => ['id' => $w->id] + array_intersect_key($w->data, array_flip(['type', 'amount', 'at', 'note', 'item_id'])))->all(),
            'shop' => ['name' => Tenant::shop()->name],
        ];
    }

    /** @return Collection<int, Record> */
    public static function workOf(string $worker): Collection
    {
        return Record::where(['kind' => 'item', 'removed' => false])->where('data', 'like', '%"worker_id":"'.$worker.'"%')->get();
    }

    /** A tailor opens only the pictures and voice notes that belong to own work. */
    public static function mayOpen(Member $member, string $file): bool
    {
        return $member->role !== 'karigar' || str_contains((string) json_encode(self::mine($member)['work']), $file);
    }
}
