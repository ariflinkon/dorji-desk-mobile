<?php

namespace App\Support;

/**
 * Every kind of record: its fields, who reads it, who writes it. Nothing outside this list is ever kept or sent.
 *
 * Types: s short text, t long text, n number, b yes or no, d day, a moment, u UUID, us list of UUIDs, j small structure.
 * `ledger`: written once, put right only with another entry. `new`: cannot be begun when the package has ended.
 * `parent`: what it belongs to, and takes its branch from.
 */
class Kinds
{
    private const ALL = ['owner', 'manager', 'cutter', 'cashier'];

    private const DESK = ['owner', 'manager', 'cashier'];

    private const HEAD = ['owner', 'manager'];

    public const STAGES = ['new', 'cut', 'sew', 'hand', 'iron', 'trial', 'alter', 'ready', 'done'];

    public const METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'card', 'bank'];

    /** @var array<string, array<string, mixed>> */
    private const LIST = [
        'shop' => ['fields' => ['name' => 's', 'name_en' => 's', 'type' => 's', 'phone' => 's', 'address' => 't', 'logo' => 'u', 'terms' => 't', 'stages' => 'j', 'look' => 'j', 'lang' => 's', 'simple' => 'b', 'unit' => 's', 'day_orders' => 'n', 'day_weight' => 'n', 'off_days' => 'j', 'seasons' => 'j',
            'ladies_pin' => 'j', 'texts' => 'j', 'use_stock' => 'b', 'measure_months' => 'n', 'urgent_fee' => 'n', 'public' => 'b', 'about' => 't', 'ready_days' => 'n', 'setup' => 'b', 'overtime_rate' => 'n'], 'read' => self::ALL, 'write' => self::HEAD],
        'branch' => ['fields' => ['name' => 's!', 'address' => 't', 'phone' => 's', 'factory' => 'b', 'off' => 'b'], 'read' => self::ALL, 'write' => ['owner']],
        'garment' => ['fields' => ['code' => 's', 'name' => 's!', 'name_en' => 's', 'group' => 's', 'shape' => 's', 'fields' => 'j', 'styles' => 'j', 'price' => 'n', 'wages' => 'j', 'weight' => 'n', 'cloth' => 'n', 'off' => 'b', 'sort' => 'n'], 'read' => self::ALL, 'write' => self::HEAD],
        'customer' => ['fields' => ['name' => 's!', 'phone' => 's', 'address' => 't', 'photo' => 'u', 'note' => 't', 'tags' => 'j', 'gender' => 's', 'opening' => 'n', 'pages' => 'us'], 'read' => self::ALL, 'write' => self::DESK, 'new' => true],
        'person' => ['fields' => ['customer_id' => 'u!', 'name' => 's!', 'relation' => 's', 'gender' => 's'], 'read' => self::ALL, 'write' => self::DESK, 'new' => true, 'parent' => 'customer_id'],
        'measure' => ['fields' => ['person_id' => 'u!', 'customer_id' => 'u!', 'garment_id' => 'u!', 'values' => 'j', 'styles' => 'j', 'unit' => 's', 'note' => 't', 'photos' => 'us', 'at' => 'a', 'why' => 's'], 'read' => self::ALL, 'write' => self::ALL, 'new' => true, 'parent' => 'customer_id'],
        'order' => ['fields' => ['customer_id' => 'u!', 'memo' => 's!', 'type' => 's', 'status' => 's', 'at' => 'a', 'trial' => 'd', 'due' => 'd', 'due_time' => 's', 'urgent' => 'n', 'discount' => 'n', 'note' => 't', 'voice' => 'u', 'voice_secs' => 'n', 'photos' => 'us', 'branch_id' => 'u', 'token' => 's', 'pin' => 's', 'season' => 's',
            'home' => 'j', 'why' => 't', 'rating' => 'n', 'rating_note' => 't', 'bulk' => 'j', 'delivered_at' => 'a', 'old_id' => 'u'], 'read' => self::ALL, 'write' => self::DESK, 'new' => true, 'day' => 'due'],
        'item' => ['fields' => ['order_id' => 'u!', 'person_id' => 'u', 'garment_id' => 'u', 'name' => 's!', 'group' => 's', 'qty' => 'n', 'price' => 'n', 'extra' => 'n', 'values' => 'j', 'styles' => 'j', 'unit' => 's', 'measure_id' => 'u', 'designs' => 'us', 'draws' => 'j', 'design_note' => 't', 'photos' => 'us', 'approve' => 's', 'approve_note' => 't',
            'stage' => 's', 'log' => 'j', 'jobs' => 'j', 'hand' => 'b', 'shelf' => 's', 'cloth' => 'j', 'uses' => 'j', 'work_branch' => 'u', 'delivered' => 'n', 'weight' => 'n', 'alteration' => 'b', 'size' => 's'], 'read' => self::ALL, 'write' => self::ALL, 'parent' => 'order_id'],
        'payment' => ['fields' => ['type' => 's!', 'order_id' => 'u', 'customer_id' => 'u', 'supplier_id' => 'u', 'vendor_job_id' => 'u', 'method' => 's!', 'amount' => 'n!', 'at' => 'a', 'note' => 't', 'fix_of' => 'u', 'branch_id' => 'u'], 'read' => self::DESK, 'write' => self::DESK, 'ledger' => true, 'parent' => 'order_id', 'day' => 'at'],
        'worker' => ['fields' => ['name' => 's!', 'phone' => 's', 'job' => 's', 'pay' => 's', 'salary' => 'n', 'instalment' => 'n', 'photo' => 'u', 'note' => 't', 'off' => 'b', 'branch_id' => 'u', 'rates' => 'j', 'opening_due' => 'n', 'opening_dadon' => 'n'], 'read' => self::ALL, 'write' => self::HEAD],
        'attendance' => ['fields' => ['worker_id' => 'u!', 'day' => 'd!', 'state' => 's!', 'hours' => 'n'], 'read' => self::HEAD, 'write' => self::HEAD, 'parent' => 'worker_id', 'day' => 'day'],
        'wage' => ['fields' => ['worker_id' => 'u!', 'type' => 's!', 'amount' => 'n!', 'at' => 'a', 'note' => 't', 'item_id' => 'u', 'job_id' => 'u', 'method' => 's', 'month' => 's', 'fix_of' => 'u'], 'read' => self::HEAD, 'write' => self::HEAD, 'ledger' => true, 'parent' => 'worker_id', 'day' => 'at'],
        'expense' => ['fields' => ['category' => 's!', 'amount' => 'n!', 'method' => 's', 'at' => 'a', 'note' => 't', 'photo' => 'u', 'branch_id' => 'u'], 'read' => self::DESK, 'write' => self::DESK, 'day' => 'at'],
        'closing' => ['fields' => ['day' => 'd!', 'expected' => 'n', 'counted' => 'n!', 'note' => 't', 'branch_id' => 'u'], 'read' => self::DESK, 'write' => self::DESK, 'day' => 'day'],
        'vendor_job' => ['fields' => ['item_id' => 'u!', 'order_id' => 'u!', 'vendor' => 's!', 'work' => 's', 'sent_at' => 'a', 'back_by' => 'd', 'back_at' => 'a', 'cost' => 'n', 'note' => 't'], 'read' => self::ALL, 'write' => self::ALL, 'parent' => 'order_id'],
        'trial' => ['fields' => ['item_id' => 'u!', 'order_id' => 'u!', 'result' => 's!', 'note' => 't', 'photos' => 'us', 'changes' => 'j', 'charge' => 'n', 'at' => 'a'], 'read' => self::ALL, 'write' => self::ALL, 'parent' => 'order_id'],
        'complaint' => ['fields' => ['order_id' => 'u!', 'item_id' => 'u', 'type' => 's!', 'source' => 's', 'worker_id' => 'u', 'note' => 't', 'amount' => 'n', 'photos' => 'us', 'at' => 'a', 'solved' => 'b'], 'read' => self::ALL, 'write' => self::ALL, 'parent' => 'order_id'],
        'delivery' => ['fields' => ['order_id' => 'u!', 'items' => 'j', 'proof' => 's', 'sign' => 'u', 'photo' => 'u', 'to' => 's', 'at' => 'a', 'note' => 't'], 'read' => self::DESK, 'write' => self::DESK, 'parent' => 'order_id'],
        'reminder' => ['fields' => ['order_id' => 'u', 'customer_id' => 'u', 'event' => 's', 'channel' => 's', 'at' => 'a'], 'read' => self::DESK, 'write' => self::DESK, 'parent' => 'order_id'],
        'design' => ['fields' => ['name' => 's!', 'part' => 's', 'draw' => 's', 'photos' => 'us', 'price' => 'n', 'cloth' => 'n', 'public' => 'b', 'note' => 't', 'garment_id' => 'u', 'off' => 'b'], 'read' => self::ALL, 'write' => self::HEAD],
        'stock' => ['fields' => ['name' => 's!', 'type' => 's', 'unit' => 's', 'cost' => 'n', 'price' => 'n', 'low' => 'n', 'width' => 'n', 'photo' => 'u', 'color' => 's', 'scrap' => 'b', 'off' => 'b'], 'read' => self::ALL, 'write' => self::DESK],
        'stock_move' => ['fields' => ['stock_id' => 'u!', 'type' => 's!', 'qty' => 'n!', 'cost' => 'n', 'price' => 'n', 'amount' => 'n', 'supplier_id' => 'u', 'item_id' => 'u', 'at' => 'a', 'note' => 't', 'method' => 's', 'branch_id' => 'u'], 'read' => self::DESK, 'write' => self::DESK, 'ledger' => true, 'day' => 'at'],
        'supplier' => ['fields' => ['name' => 's!', 'phone' => 's', 'address' => 't', 'opening' => 'n', 'off' => 'b'], 'read' => self::DESK, 'write' => self::DESK],
        'bulk_person' => ['fields' => ['order_id' => 'u!', 'name' => 's!', 'roll' => 's', 'class' => 's', 'gender' => 's', 'size' => 's', 'values' => 'j', 'got_at' => 'a', 'note' => 't'], 'read' => self::ALL, 'write' => self::DESK, 'parent' => 'order_id'],
        'appointment' => ['fields' => ['name' => 's!', 'phone' => 's', 'at' => 'a', 'note' => 't', 'state' => 's', 'design_id' => 'u'], 'read' => self::DESK, 'write' => self::DESK],
        'notice' => ['fields' => ['text' => 't', 'text_en' => 't', 'at' => 'a', 'read' => 'b', 'link' => 's'], 'read' => ['owner'], 'write' => []],
    ];

    /** What people who only cut and sew are never sent. */
    private const HIDDEN = [
        'shop' => ['texts'],
        'customer' => ['phone', 'address', 'note', 'tags', 'opening', 'pages', 'photo'],
        'order' => ['urgent', 'discount', 'token', 'pin', 'home', 'bulk', 'rating', 'rating_note', 'why'],
        'item' => ['price', 'extra'],
        'garment' => ['price', 'wages'],
        'worker' => ['phone', 'salary', 'instalment', 'rates', 'opening_due', 'opening_dadon', 'note'],
        'trial' => ['charge'], 'vendor_job' => ['cost'], 'complaint' => ['amount'], 'design' => ['price'], 'stock' => ['cost', 'price'],
    ];

    /** @return array<string, mixed>|null */
    public static function of(string $kind): ?array
    {
        return self::LIST[$kind] ?? null;
    }

    /** @return list<string> */
    public static function readable(string $role): array
    {
        return array_keys(array_filter(self::LIST, fn (array $k): bool => in_array($role, $k['read'], true)));
    }

    /** @return list<string> */
    public static function hidden(string $kind, string $role): array
    {
        return in_array($role, ['cutter', 'karigar'], true) ? self::HIDDEN[$kind] ?? [] : [];
    }

    /**
     * Only known fields, each of its own type. A value that does not fit is refused with the name of the field.
     *
     * @param  array<string, mixed>  $data
     * @return array{0: array<string, mixed>, 1: ?string} the clean data, and the first field that is wrong
     */
    public static function clean(string $kind, array $data, bool $whole): array
    {
        $clean = [];
        foreach (self::LIST[$kind]['fields'] as $name => $type) {
            [$must, $type] = [str_ends_with($type, '!'), rtrim($type, '!')];
            if (! array_key_exists($name, $data)) {
                if ($must && $whole) {
                    return [[], $name];
                }

                continue;
            }
            $value = $data[$name];
            if ($value === null || $value === '') {
                if ($must) {
                    return [[], $name];
                }
                $clean[$name] = null;

                continue;
            }
            $good = match ($type) {
                's' => is_scalar($value) && mb_strlen((string) $value) <= 160,
                't' => is_scalar($value) && mb_strlen((string) $value) <= 3000,
                'n' => is_numeric($value) && abs((float) $value) < 1e9,
                'b' => is_bool($value) || in_array($value, [0, 1], true),
                'd' => is_string($value) && preg_match('/^\d{4}-\d\d-\d\d$/D', $value) && strtotime($value) !== false,
                'a' => is_string($value) && strlen($value) <= 30 && preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d/', $value) && strtotime($value) !== false,
                'u' => is_string($value) && self::isId($value),
                'us' => is_array($value) && count($value) <= 60 && array_filter($value, fn ($v): bool => ! is_string($v) || ! self::isId($v)) === [],
                default => is_array($value) && strlen((string) json_encode($value, JSON_UNESCAPED_UNICODE)) <= 60000,
            };
            if (! $good) {
                return [[], $name];
            }
            $clean[$name] = match ($type) {
                's', 't' => trim((string) $value), 'n' => round((float) $value, 3) + 0, 'b' => (bool) $value, 'us' => array_values($value), default => $value
            };
        }

        return [$clean, null];
    }

    public static function isId(string $text): bool
    {
        return (bool) preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/D', $text);
    }
}
