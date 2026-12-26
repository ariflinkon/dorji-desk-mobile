<?php

namespace App\Services;

use App\Models\Member;
use App\Models\Shop;
use App\Support\Kinds;
use App\Support\Phone;
use App\Support\Tenant;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Opens a shop with everything it needs on the first day: garments, measures, prices and wages to change as it likes. */
class Setup
{
    public const TYPES = ['gents' => ['জেন্টস টেইলার্স', 'Gents tailor'], 'ladies' => ['লেডিস টেইলার্স', 'Ladies tailor'], 'both' => ['জেন্টস ও লেডিস', 'Gents and ladies'], 'boutique' => ['বুটিক', 'Boutique']];

    public function __construct(private readonly Sync $sync) {}

    /** @param array{id: int, name: string} $owner @param array<string, mixed> $more */
    public function open(string $name, string $type, array $owner, ?string $phone, array $more = []): Shop
    {
        return DB::transaction(function () use ($name, $type, $owner, $phone, $more): Shop {
            $slug = Str::limit(Str::slug($name), 40, '');
            $shop = Shop::create($more + ['uuid' => (string) Str::uuid(), 'hub_user_id' => $owner['id'], 'name' => $name, 'slug' => ($slug === '' ? 'tailor' : $slug).'-'.Str::lower(Str::random(5)), 'refer_code' => self::code()]);
            Tenant::for($shop, function () use ($shop, $name, $type, $owner, $phone): void {
                Member::create(['hub_user_id' => $owner['id'], 'name' => $owner['name'], 'role' => 'owner']);
                $this->row('shop', $shop->uuid, ['name' => $name, 'type' => $type, 'phone' => $phone, 'stages' => array_values(array_diff(Kinds::STAGES, ['hand'])), 'lang' => 'bn', 'unit' => 'inch', 'day_orders' => 15, 'day_weight' => 20, 'off_days' => [5], 'use_stock' => true,
                    'measure_months' => 12, 'urgent_fee' => 200, 'public' => false, 'ready_days' => 7, 'overtime_rate' => 50, 'terms' => "মেমো ছাড়া পোশাক দেওয়া হয় না।\n৩ মাসের মধ্যে পোশাক না নিলে দোকান দায়ী নয়।", 'seasons' => array_map(fn (string $s): array => ['id' => (string) Str::uuid(), 'name' => $s, 'percent' => 20, 'on' => false], ['ঈদ', 'পূজা', 'বিয়ের সিজন'])]);
                $this->row('branch', Sync::fixedId($shop->uuid, 'main'), ['name' => 'মূল দোকান', 'factory' => false]);
                $all = self::presets();
                $on = ['gents' => ['gents', 'uniform', 'kids'], 'ladies' => ['ladies', 'kids'], 'boutique' => ['ladies', 'kids', 'gents']][$type] ?? ['gents', 'ladies', 'kids', 'uniform'];
                foreach ($all['garments'] as $n => $g) {
                    $this->row('garment', Sync::fixedId($shop->uuid, $g['code']), ['code' => $g['code'], 'name' => $g['name'], 'name_en' => $g['en'], 'group' => $g['group'], 'shape' => $g['shape'], 'price' => $g['price'], 'wages' => $g['wages'], 'weight' => $g['weight'], 'cloth' => $g['cloth'], 'off' => ! in_array($g['group'], $on, true), 'sort' => $n,
                        'fields' => array_map(fn (string $f): array => ['k' => $f, 'bn' => $all['fields'][$f][0], 'en' => $all['fields'][$f][1], 'min' => $all['fields'][$f][2], 'max' => $all['fields'][$f][3]], $g['fields']),
                        'styles' => array_map(fn (string $s): array => ['k' => $s, 'bn' => $all['styles'][$s][0], 'en' => $all['styles'][$s][1], 'of' => $all['styles'][$s][2]], $g['styles'])]);
                }
            });

            return $shop;
        });
    }

    /** @param array<string, mixed> $data */
    private function row(string $kind, string $id, array $data): void
    {
        $this->sync->seed($kind, $id, $data);
    }

    private static function code(): string
    {
        do {
            $code = strtoupper(Str::random(7));
        } while (Shop::where('refer_code', $code)->exists());

        return $code;
    }

    /** @return array{fields: array<string, array<int, mixed>>, styles: array<string, array<int, mixed>>, garments: list<array<string, mixed>>} */
    public static function presets(): array
    {
        return json_decode((string) file_get_contents(resource_path('garments.json')), true, flags: JSON_THROW_ON_ERROR);
    }

    /** @param array<string, mixed> $answers @return array<string, list<string>> what is wrong, by field */
    public static function mistakes(array $answers, bool $en): array
    {
        $errors = [];
        filled($answers['company'] ?? null) || $errors['answers.company'] = [$en ? 'Enter the name of the shop.' : 'দোকানের নাম লিখুন।'];
        isset(self::TYPES[(string) ($answers['type'] ?? '')]) || $errors['answers.type'] = [$en ? 'Choose one.' : 'একটি বাছুন।'];
        Phone::clean((string) ($answers['phone'] ?? '')) !== null || $errors['answers.phone'] = [$en ? 'Enter a mobile number with 11 digits.' : '১১ সংখ্যার মোবাইল নম্বর লিখুন।'];
        filled($answers['refer'] ?? null) && ! Shop::where('refer_code', strtoupper(trim((string) $answers['refer'])))->exists() && $errors['answers.refer'] = [$en ? 'Nobody has this code. Leave it empty if you have none.' : 'এই কোড কারও নেই। কোড না থাকলে ঘরটি খালি রাখুন।'];

        return $errors;
    }
}
