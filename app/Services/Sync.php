<?php

namespace App\Services;

use App\Exceptions\Refused;
use App\Models\Audit;
use App\Models\Member;
use App\Models\Record;
use App\Models\Shop;
use App\Support\Kinds;
use App\Support\Tenant;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Ramsey\Uuid\Uuid;

/**
 * Takes what a device wrote, one change at a time, and gives every record a place in the line (`seq`) from which the other devices read on.
 *
 * A change carries an id of its own, so one that is sent twice counts once. It holds only the fields that were changed: two people who change
 * different fields of the same record both keep their work.
 */
class Sync
{
    public function __construct(private readonly Messenger $messenger) {}

    /** @param array<string, mixed> $op @return array<string, mixed> */
    public function take(Member $member, array $op): array
    {
        $id = (string) ($op['op'] ?? '');
        try {
            if (! Kinds::isId($id) || ! Kinds::isId((string) ($op['id'] ?? ''))) {
                throw new Refused('ID', 'এন্ট্রিটি ঠিক নেই।', 'The entry is not right.');
            }
            DB::transaction(function () use ($member, $op, $id): void {
                // One writer at a time for a shop: the places in the line stay in order.
                Shop::whereKey(Tenant::id())->lockForUpdate()->first();
                if (DB::table('ops')->where('id', $id)->exists()) {
                    return;
                }
                DB::table('ops')->insert(['id' => $id, 'shop_id' => Tenant::id(), 'created_at' => now()]);
                $op['kind'] === 'finish' ? $this->finish($member, $op) : $this->write($member, $op);
            });

            return ['op' => $id, 'ok' => true];
        } catch (Refused $e) {
            return ['op' => $id, 'ok' => false, 'code' => $e->reason, 'bn' => $e->bn, 'en' => $e->en];
        }
    }

    /** @param array<string, mixed> $op */
    private function write(Member $member, array $op): void
    {
        $kind = (string) ($op['kind'] ?? '');
        $rules = Kinds::of($kind);
        if ($rules === null || ! in_array($member->role, $rules['write'], true)) {
            throw new Refused('NOT_ALLOWED', 'এই কাজের অনুমতি আপনার নেই।', 'You are not allowed to do that.');
        }
        $record = Record::withoutGlobalScopes()->lockForUpdate()->find($op['id']);
        if ($record !== null && ($record->shop_id !== Tenant::id() || $record->kind !== $kind)) {
            throw new Refused('TAKEN', 'এন্ট্রিটি নেওয়া যায়নি।', 'The entry could not be taken.');
        }
        if ($record !== null && ! See::here($member, $record)) {
            throw new Refused('NOT_ALLOWED', 'এটি অন্য শাখার।', 'This belongs to another branch.');
        }
        if ($op['remove'] ?? false) {
            $record === null || $this->remove($member, $record, $rules);

            return;
        }
        if ($record !== null && ($rules['ledger'] ?? false)) {
            return;                                                 // it is here already, as it was written
        }
        [$data, $wrong] = Kinds::clean($kind, (array) ($op['data'] ?? []), $record === null);
        if ($wrong !== null) {
            throw new Refused('FIELD', "একটি ঘর ঠিক নেই ($wrong)।", "A field is not right ($wrong).");
        }
        // What somebody cannot see, nobody expects them to change.
        $data = array_diff_key($data, array_flip(Kinds::hidden($kind, $member->role)));
        if ($kind === 'item' && in_array($member->role, ['cutter', 'karigar'], true) && isset($data['jobs'])) {
            $rates = array_column($record?->get('jobs') ?? [], 'rate', 'id');
            $data['jobs'] = array_map(fn (array $j): array => ['rate' => $rates[$j['id'] ?? ''] ?? 0] + $j, $data['jobs']);
        }
        $record === null ? $this->begin($member, $kind, $rules, $op, $data) : $this->change($member, $record, $data);
    }

    /** @param array<string, mixed> $rules @param array<string, mixed> $op @param array<string, mixed> $data */
    private function begin(Member $member, string $kind, array $rules, array $op, array $data): void
    {
        $shop = Tenant::shop();
        if ($kind === 'shop') {
            throw new Refused('NOT_ALLOWED', 'দোকান একটিই।', 'There is only one shop here.');
        }
        if (in_array($member->role, ['cutter', 'karigar'], true) && in_array($kind, ['item', 'customer'], true)) {
            throw new Refused('NOT_ALLOWED', 'এই কাজের অনুমতি আপনার নেই।', 'You are not allowed to do that.');
        }
        if (($rules['new'] ?? false) && ! $shop->isRunning() && ! $this->writtenBefore($shop, $op)) {
            throw new Refused('PACKAGE_ENDED', 'প্যাকেজের মেয়াদ শেষ। পুরনো সব দেখা যাবে, নতুন অর্ডারের জন্য নবায়ন করুন।', 'The package has ended. You can still see everything; renew to take new orders.');
        }
        $this->limits($shop, $kind, $data);
        $parent = isset($rules['parent']) && isset($data[$rules['parent']]) ? $data[$rules['parent']] : null;
        $above = $parent === null ? null : Record::where('removed', false)->find($parent);
        if ($parent !== null && $above === null) {
            throw new Refused('PARENT', 'যার সাথে এটি যুক্ত, সেটি পাওয়া যায়নি।', 'What this belongs to was not found.');
        }
        if (isset($data['amount']) && (($rules['ledger'] ?? false) || $kind === 'expense')) {
            $signed = in_array($data['type'] ?? '', ['fix', 'use', 'piece'], true) || $kind === 'stock_move';
            if (! $signed && $data['amount'] <= 0) {
                throw new Refused('AMOUNT', 'টাকার অঙ্ক শূন্যের বেশি হতে হবে।', 'The amount has to be more than zero.');
            }
        }
        $data['at'] = array_key_exists('at', $rules['fields']) ? ($data['at'] ?? now()->toIso8601String()) : null;
        $data = array_filter($data, fn ($v): bool => $v !== null);
        $branch = $data['branch_id'] ?? $above?->branch_id ?? $member->branch_id;
        if ($branch !== null && array_key_exists('branch_id', $rules['fields'])) {
            $data['branch_id'] = $branch;
        }
        $record = new Record(['id' => $op['id'], 'kind' => $kind, 'parent' => $parent, 'branch_id' => $branch, 'member_id' => $member->id, 'data' => $data]);
        $this->keep($record, $rules);
        $this->note($member, 'new', $record, null, $data);
        $this->follow($member, $record, []);
    }

    /** An order written on a phone without internet while the package still ran is taken, for a week. @param array<string, mixed> $op */
    private function writtenBefore(Shop $shop, array $op): bool
    {
        $end = max((int) ($shop->access['ends_at'] ?? 0), (int) ($shop->access['grace_until'] ?? 0));
        $at = strtotime((string) ($op['at'] ?? '')) ?: time();

        return $shop->suspended_reason === null && $end > 0 && $at < $end && $end > time() - 7 * 86400;
    }

    /** @param array<string, mixed> $data */
    private function limits(Shop $shop, string $kind, array $data): void
    {
        $of = fn (string $kind) => Record::where(['kind' => $kind, 'removed' => false]);
        $full = match ($kind) {
            'branch' => ($most = $shop->allows('max_branches')) !== null && $of('branch')->count() >= (int) $most,
            'order' => (($most = $shop->allows('orders_month')) !== null && $most !== 0 && $of('order')->where('created_at', '>=', now()->startOfMonth())->count() >= (int) $most) || (($data['type'] ?? '') === 'bulk' && ! $shop->allows('bulk')),
            'stock', 'supplier' => ! $shop->allows('stock'),
            default => false,
        };
        if ($full) {
            throw new Refused('LIMIT', 'আপনার প্যাকেজে এর বেশি হয় না। বড় প্যাকেজ নিলে চলবে।', 'Your package does not allow more. A bigger one does.');
        }
    }

    /** @param array<string, mixed> $data */
    private function change(Member $member, Record $record, array $data): void
    {
        $was = $record->data;
        $rules = Kinds::of($record->kind);
        // Where it hangs never changes.
        isset($rules['parent']) && $data = array_diff_key($data, [$rules['parent'] => 1]);
        // Everyone's steps stay in the log, also when two devices moved the same garment.
        if (isset($data['log'], $was['log'])) {
            $data['log'] = collect([...$was['log'], ...$data['log']])->unique(fn (array $l): string => ($l['s'] ?? '').($l['at'] ?? ''))->sortBy('at')->values()->all();
        }
        $new = array_filter(array_merge($was, $data), fn ($v): bool => $v !== null);
        if ($new == $was && ! $record->removed) {
            return;
        }
        $record->data = $new;
        $record->removed = false;
        array_key_exists('branch_id', $data) && $record->kind !== 'payment' && $record->branch_id = $data['branch_id'];
        $this->keep($record, $rules);
        if ($record->kind === 'order' && array_key_exists('branch_id', $data)) {
            foreach (Record::where('parent', $record->id)->whereNotIn('kind', ['payment'])->where('removed', false)->get() as $part) {
                $part->branch_id = $record->branch_id;
                $this->keep($part, Kinds::of($part->kind));
            }
        }
        $changed = array_filter($data, fn ($v, $k): bool => ($was[$k] ?? null) != $v, ARRAY_FILTER_USE_BOTH);
        $this->note($member, 'change', $record, array_intersect_key($was, $changed), $changed);
        $this->follow($member, $record, $was);
    }

    /** @param array<string, mixed> $rules */
    private function remove(Member $member, Record $record, array $rules): void
    {
        if ($rules['ledger'] ?? false) {
            throw new Refused('LEDGER', 'টাকার এন্ট্রি মোছা যায় না। ভুল হলে সংশোধনী এন্ট্রি দিন।', 'An entry of money is never deleted. Correct it with another entry.');
        }
        if ($record->kind === 'shop' || (in_array($member->role, ['cutter', 'karigar', 'cashier'], true) && $record->kind !== 'reminder')) {
            throw new Refused('NOT_ALLOWED', 'মুছতে মালিক বা ম্যানেজার লাগবে।', 'Only the owner or a manager can delete.');
        }
        if ($record->removed) {
            return;
        }
        if ($record->kind === 'order' && Record::where(['parent' => $record->id, 'kind' => 'payment'])->exists()) {
            throw new Refused('PAID', 'এই অর্ডারে টাকার এন্ট্রি আছে, তাই মোছা যাবে না। বাতিল করুন।', 'Money was written on this order, so it cannot be deleted. Cancel it instead.');
        }
        foreach ($record->kind === 'order' ? Record::where('parent', $record->id)->get()->push($record) : [$record] as $one) {
            $one->removed = true;
            $this->keep($one, Kinds::of($one->kind));
            $this->note($member, 'remove', $one, $one->data, null);
            $one->kind === 'item' && $this->stock($member, $one);
        }
        in_array($record->kind, ['order', 'expense', 'customer', 'closing'], true) && $this->tell($member, $this->label($record).' মুছেছেন', 'deleted '.$this->label($record, true), $record);
    }

    /** @param array<string, mixed> $rules */
    private function keep(Record $record, array $rules): void
    {
        $record->seq = $this->next();
        $day = isset($rules['day']) ? $record->get($rules['day']) : null;
        $record->day = $day === null ? null : (strlen($day) === 10 ? $day : Carbon::parse($day)->timezone('Asia/Dhaka')->format('Y-m-d'));
        if ($record->kind === 'order') {
            $token = $record->get('token');
            $record->token = is_string($token) && preg_match('/^[A-Za-z0-9]{20,40}$/D', $token) ? $token : ($record->token ?? Str::random(24));
            $record->token !== $token && $record->data = ['token' => $record->token] + $record->data;
        }
        $record->save();
    }

    private function next(): int
    {
        Shop::whereKey(Tenant::id())->increment('seq');

        return (int) Shop::whereKey(Tenant::id())->value('seq');
    }

    /** @param array<string, mixed>|null $was @param array<string, mixed>|null $now */
    private function note(Member $member, string $act, Record $record, ?array $was, ?array $now): void
    {
        Audit::create(['member_id' => $member->id, 'who' => $member->name, 'act' => $act, 'kind' => $record->kind, 'record_id' => $record->id, 'was' => $was, 'now' => $now]);
    }

    // ------------------------------------------------------------------ what follows from it

    /** @param array<string, mixed> $was */
    private function follow(Member $member, Record $record, array $was): void
    {
        $data = $record->data;
        if ($record->kind === 'item') {
            $this->wages($member, $record);
            $this->stock($member, $record);
            $order = Record::where('kind', 'order')->find($record->parent);
            $order && ($was['stage'] ?? null) !== ($data['stage'] ?? null) && $was !== [] && $this->messenger->stage($order);
        }
        if ($record->kind === 'order') {
            $was === [] && $this->messenger->confirm($record);
            if (($data['status'] ?? null) === 'cancelled' && ($was['status'] ?? null) !== 'cancelled') {
                Record::where(['parent' => $record->id, 'kind' => 'item'])->get()->each(fn (Record $i) => $this->stock($member, $i));
                $was !== [] && $this->tell($member, $this->label($record).' বাতিল করেছেন', 'cancelled '.$this->label($record, true), $record);
            }
        }
        if (in_array($data['type'] ?? null, ['refund', 'fix'], true) && in_array($record->kind, ['payment', 'wage'], true)) {
            $this->tell($member, ($data['type'] === 'fix' ? 'টাকার সংশোধনী দিয়েছেন: ৳' : 'টাকা ফেরত দিয়েছেন: ৳').$data['amount'], ($data['type'] === 'fix' ? 'corrected money: ৳' : 'gave money back: ৳').$data['amount'], $record);
        }
        if ($record->kind === 'expense' && $was !== [] && ($was['amount'] ?? null) != ($data['amount'] ?? null)) {
            $this->tell($member, 'খরচের অঙ্ক বদলেছেন: ৳'.$was['amount'].' থেকে ৳'.$data['amount'], 'changed a cost from ৳'.$was['amount'].' to ৳'.$data['amount'], $record);
        }
    }

    /** The owner hears what others took away or changed about money. */
    private function tell(Member $member, string $bn, string $en, Record $about): void
    {
        if ($member->role !== 'owner') {
            $this->notice("$member->name $bn", "$member->name $en", $about->kind === 'order' ? $about->id : ($about->parent ?? null));
        }
    }

    public function notice(string $bn, string $en, ?string $order = null): void
    {
        DB::transaction(function () use ($bn, $en, $order): void {
            Shop::whereKey(Tenant::id())->lockForUpdate()->first();
            $this->keep(new Record(['id' => (string) Str::uuid(), 'kind' => 'notice', 'data' => array_filter(['text' => $bn, 'text_en' => $en, 'at' => now()->toIso8601String(), 'read' => false, 'link' => $order], fn ($v): bool => $v !== null)]), Kinds::of('notice'));
        });
    }

    /** Something the server itself writes, such as an appointment from the page of the shop. @param array<string, mixed> $data */
    public function put(string $kind, array $data, ?string $id = null): Record
    {
        return DB::transaction(function () use ($kind, $data, $id): Record {
            Shop::whereKey(Tenant::id())->lockForUpdate()->first();
            $record = $id === null ? new Record(['id' => (string) Str::uuid(), 'kind' => $kind, 'data' => []]) : Record::lockForUpdate()->findOrFail($id);
            $record->data = array_filter(array_merge($record->data, $data), fn ($v): bool => $v !== null);
            $rules = Kinds::of($kind);
            isset($rules['parent']) && $record->parent = $record->get($rules['parent']);
            $this->keep($record, $rules);

            return $record;
        });
    }

    /** The first things of a new shop. @param array<string, mixed> $data */
    public function seed(string $kind, string $id, array $data): void
    {
        $this->keep(new Record(['id' => $id, 'kind' => $kind, 'data' => array_filter($data, fn ($v): bool => $v !== null)]), Kinds::of($kind));
    }

    private function label(Record $record, bool $en = false): string
    {
        return match ($record->kind) {
            'order' => ($en ? 'order ' : 'অর্ডার ').$record->get('memo'), 'expense' => ($en ? 'the cost ৳' : 'খরচ ৳').$record->get('amount'),
            'customer' => ($en ? 'the customer ' : 'কাস্টমার ').$record->get('name'), default => ($en ? 'the closing of ' : 'ক্যাশ ক্লোজিং ').$record->get('day'),
        };
    }

    /** What a finished piece earns goes to the ledger of the tailor. Only the difference to what stands there is written, so nothing counts twice. */
    private function wages(Member $member, Record $item): void
    {
        $written = Record::where('kind', 'wage')->where('data', 'like', '%"item_id":"'.$item->id.'"%')->get()->where(fn (Record $w): bool => $w->get('type') === 'piece');
        $jobs = collect($item->get('jobs') ?? [])->filter(fn ($j): bool => is_array($j) && Kinds::isId((string) ($j['id'] ?? '')))->keyBy('id');
        foreach ($jobs->keys()->merge($written->map(fn (Record $w) => $w->get('job_id')))->unique() as $id) {
            $job = $jobs[$id] ?? null;
            $per = $written->filter(fn (Record $w): bool => $w->get('job_id') === $id)->groupBy('parent')->map(fn ($all) => $all->sum(fn (Record $w) => (float) $w->get('amount')));
            $should = $job !== null && filled($job['done_at'] ?? null) && isset($job['worker_id']) ? [$job['worker_id'] => round((float) ($job['rate'] ?? 0) * (float) $item->get('qty', 1), 2)] : [];
            foreach ($per->keys()->merge(array_keys($should))->unique() as $worker) {
                $more = round(($should[$worker] ?? 0) - ($per[$worker] ?? 0), 2);
                if ($more != 0 && Record::where('kind', 'worker')->whereKey($worker)->exists()) {
                    $this->keep(new Record(['id' => (string) Str::uuid(), 'kind' => 'wage', 'parent' => $worker, 'branch_id' => $item->branch_id, 'member_id' => $member->id, 'data' => [
                        'worker_id' => $worker, 'type' => 'piece', 'amount' => $more, 'at' => now()->toIso8601String(), 'note' => $item->get('name').($item->get('qty', 1) > 1 ? ' × '.$item->get('qty') : ''), 'item_id' => $item->id, 'job_id' => $id]]), Kinds::of('wage'));
                }
            }
        }
    }

    /** Cloth and buttons used for a garment leave the stock, and come back when it was cancelled before the scissors. */
    private function stock(Member $member, Record $item): void
    {
        $order = Record::where('kind', 'order')->find($item->parent);
        $back = $item->removed || ($order?->get('status') === 'cancelled' && $item->get('stage', 'new') === 'new');
        $should = collect($back ? [] : ($item->get('uses') ?? []))->filter(fn ($u): bool => is_array($u) && isset($u['stock_id']))->groupBy('stock_id')->map(fn ($all) => -$all->sum(fn (array $u) => (float) ($u['qty'] ?? 0)));
        $written = Record::where('kind', 'stock_move')->where('data', 'like', '%"item_id":"'.$item->id.'"%')->get()->groupBy(fn (Record $m) => $m->get('stock_id'))->map(fn ($all) => $all->sum(fn (Record $m) => (float) $m->get('qty')));
        foreach ($should->keys()->merge($written->keys())->unique() as $id) {
            $more = round(($should[$id] ?? 0) - ($written[$id] ?? 0), 3);
            if ($more != 0 && ($stock = Record::where('kind', 'stock')->find($id))) {
                $this->keep(new Record(['id' => (string) Str::uuid(), 'kind' => 'stock_move', 'branch_id' => $item->branch_id, 'member_id' => $member->id, 'data' => [
                    'stock_id' => $id, 'type' => 'use', 'qty' => $more, 'cost' => (float) $stock->get('cost', 0), 'item_id' => $item->id, 'at' => now()->toIso8601String()]]), Kinds::of('stock_move'));
            }
        }
    }

    // ------------------------------------------------------------------ a tailor says a job is done

    /** @param array<string, mixed> $op */
    private function finish(Member $member, array $op): void
    {
        $item = Record::where(['kind' => 'item', 'removed' => false])->lockForUpdate()->find($op['id']);
        $job = (string) ($op['data']['job'] ?? '');
        $done = (bool) ($op['data']['done'] ?? true);
        $mine = collect($item?->get('jobs') ?? [])->firstWhere('id', $job);
        if ($item === null || $mine === null || ($member->role === 'karigar' && ($member->worker_id === null || ($mine['worker_id'] ?? null) !== $member->worker_id)) || $member->role === 'cashier') {
            throw new Refused('NOT_ALLOWED', 'কাজটি আপনার নামে নেই।', 'This work is not yours.');
        }
        if (filled($mine['done_at'] ?? null) === $done) {
            return;
        }
        if (! $done && $member->role === 'karigar') {
            throw new Refused('NOT_ALLOWED', 'শেষ করা কাজ আবার খুলতে মালিককে বলুন।', 'Ask the owner to open finished work again.');
        }
        $was = $item->data;
        $jobs = array_map(fn (array $j): array => $j['id'] === $job ? ['done_at' => $done ? now()->toIso8601String() : null] + $j : $j, $was['jobs']);
        $data = ['jobs' => $jobs];
        $stage = $was['stage'] ?? 'new';
        // The last one of this step moves the garment on.
        if ($done && in_array($mine['job'], [$stage, $stage === 'new' ? 'cut' : ''], true) && ! collect($jobs)->contains(fn (array $j): bool => $j['job'] === $mine['job'] && blank($j['done_at'] ?? null))) {
            $next = $this->after($mine['job'], $was);
            $data += ['stage' => $next, 'log' => [...($was['log'] ?? []), ['s' => $next, 'at' => now()->toIso8601String(), 'by' => $member->name]]];
        }
        $item->data = array_merge($was, $data);
        $this->keep($item, Kinds::of('item'));
        $this->note($member, 'change', $item, array_intersect_key($was, $data), $data);
        $this->follow($member, $item, $was);
    }

    /** @param array<string, mixed> $item */
    private function after(string $stage, array $item): string
    {
        $on = Record::where('kind', 'shop')->first()?->get('stages') ?? Kinds::STAGES;
        $hand = ($item['hand'] ?? false) || collect($item['jobs'] ?? [])->contains(fn (array $j): bool => $j['job'] === 'hand');
        foreach (array_slice(Kinds::STAGES, array_search($stage, Kinds::STAGES, true) + 1) as $next) {
            if ($next !== 'alter' && ($next !== 'hand' || $hand) && (in_array($next, $on, true) || in_array($next, ['ready', 'done'], true))) {
                return $next;
            }
        }

        return 'ready';
    }

    /** An id that is always the same for the same thing. */
    public static function fixedId(string ...$parts): string
    {
        return Uuid::uuid5(Uuid::NAMESPACE_URL, 'dorji:'.implode(':', $parts))->toString();
    }
}
