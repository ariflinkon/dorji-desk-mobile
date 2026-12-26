<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\Refused;
use App\Http\Controllers\Controller;
use App\Models\File;
use App\Models\Record;
use App\Models\Shop;
use App\Services\Sync;
use App\Support\Phone;
use App\Support\Platform;
use App\Support\Sums;
use App\Support\Tenant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Pages that open without signing in: how an order stands, and the showroom of a shop. */
class PublicController extends Controller
{
    /** Status, dates and what is owed. Never a phone number, a measure or a photo of the customer. */
    public function track(string $token): JsonResponse
    {
        $order = $this->order($token);
        $items = Record::where(['parent' => $order->id, 'kind' => 'item', 'removed' => false])->orderBy('created_at')->get();
        $designs = Record::where('kind', 'design')->whereIn('id', $items->flatMap(fn (Record $i): array => $i->get('designs') ?? []))->get()->keyBy('id');

        return response()->json(['brand' => Platform::brand(), 'shop' => $this->face(), 'memo' => $order->get('memo'), 'status' => $order->get('status', 'open'), 'trial' => $order->get('trial'), 'due_day' => $order->get('due'), 'sums' => Sums::order($order), 'rating' => $order->get('rating'),
            'stages' => $this->shop()->get('stages'), 'items' => $items->map(fn (Record $i): array => ['id' => $i->id, 'name' => $i->get('name'), 'qty' => $i->get('qty', 1), 'stage' => $i->get('stage', 'new'), 'group' => $i->get('group'), 'approve' => $i->get('approve'), 'approve_note' => $i->get('approve_note'),
                'draws' => $i->get('approve') ? $i->get('draws') ?? [] : [], 'design_note' => $i->get('approve') ? $i->get('design_note') : null,
                'photos' => $i->get('approve') ? array_values(array_merge(...array_map(fn (string $d): array => ($designs[$d] ?? null)?->get('photos') ?? [], $i->get('designs') ?? []), ...[[]])) : []])->values()]);
    }

    public function answer(Request $request, Sync $sync, string $token): JsonResponse
    {
        $order = $this->order($token);
        $data = $request->validate(['item' => 'nullable|uuid', 'approve' => 'required_with:item|in:yes,change', 'note' => 'nullable|string|max:500', 'rating' => 'nullable|integer|between:1,5']);
        $memo = $order->get('memo');
        if (isset($data['item'])) {
            $item = Record::where(['parent' => $order->id, 'kind' => 'item', 'removed' => false])->findOrFail($data['item']);
            abort_unless($item->get('approve') === 'ask', 409);
            $sync->put('item', ['approve' => $data['approve'], 'approve_note' => $data['note'] ?? null], $item->id);
            $sync->notice($data['approve'] === 'yes' ? "মেমো $memo: ডিজাইন অনুমোদন করেছেন" : "মেমো $memo: ডিজাইনে বদল চেয়েছেন", $data['approve'] === 'yes' ? "Memo $memo: the design was approved" : "Memo $memo: a change of the design was asked for", $order->id);
        } elseif (isset($data['rating']) && $order->get('status') === 'delivered' && $order->get('rating') === null) {
            $sync->put('order', ['rating' => $data['rating'], 'rating_note' => $data['note'] ?? null], $order->id);
            $sync->notice("মেমো $memo: {$data['rating']} তারা রেটিং দিয়েছেন", "Memo $memo: a rating of {$data['rating']} stars", $order->id);
        }

        return $this->track($token);
    }

    public function showroom(string $slug): JsonResponse
    {
        $this->open($slug);
        $shop = $this->shop();

        return response()->json(['brand' => Platform::brand(), 'shop' => $this->face() + ['about' => $shop->get('about'), 'phone' => $shop->get('phone'), 'address' => $shop->get('address'), 'type' => $shop->get('type')], 'designs' => Record::where(['kind' => 'design', 'removed' => false])->orderByDesc('created_at')->limit(300)->get()
            ->filter(fn (Record $d): bool => $d->get('public') && ! $d->get('off'))->map(fn (Record $d): array => ['id' => $d->id] + array_intersect_key($d->data, array_flip(['name', 'part', 'draw', 'photos', 'price', 'cloth', 'note'])))->values()]);
    }

    public function book(Request $request, Sync $sync, string $slug): JsonResponse
    {
        $this->open($slug);
        $data = $request->validate(['name' => 'required|string|max:80', 'phone' => 'required|string|max:20', 'day' => 'required|date_format:Y-m-d|after_or_equal:today|before:+90 days', 'time' => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/D'], 'note' => 'nullable|string|max:500', 'design' => 'nullable|uuid']);
        $phone = Phone::clean($data['phone']) ?? throw new Refused('PHONE', '১১ সংখ্যার মোবাইল নম্বর লিখুন।', 'Enter a mobile number with 11 digits.');
        if (Record::where(['kind' => 'appointment', 'removed' => false])->where('created_at', '>', now()->subDay())->get()->filter(fn (Record $a): bool => $a->get('phone') === $phone)->count() >= 3) {
            throw new Refused('MANY', 'আপনার বুকিং দোকানে পৌঁছেছে। দরকার হলে ফোন করুন।', 'Your booking has reached the shop. Please call if you need more.', 429);
        }
        $design = filled($data['design'] ?? null) ? Record::where('kind', 'design')->find($data['design'])?->id : null;
        $sync->put('appointment', ['name' => $data['name'], 'phone' => $phone, 'at' => "{$data['day']}T{$data['time']}:00+06:00", 'note' => $data['note'] ?? null, 'state' => 'new', 'design_id' => $design]);
        $sync->notice("{$data['name']} মাপ দিতে আসতে চান: {$data['day']} {$data['time']}", "{$data['name']} wants to come for measuring: {$data['day']} {$data['time']}");

        return response()->json(['ok' => true]);
    }

    /** The logo, the designs the shop shows, and those a customer is asked about. Nothing else opens here. */
    public function file(string $id): Response
    {
        $file = File::withoutGlobalScopes()->findOrFail($id);
        Tenant::use(Shop::findOrFail($file->shop_id));
        $shown = $this->shop()->get('logo') === $id || Record::where(['kind' => 'design', 'removed' => false])->where('data', 'like', "%$id%")->get()->contains(fn (Record $d): bool => (bool) $d->get('public')
            || Record::where(['kind' => 'item', 'removed' => false])->where('data', 'like', "%$d->id%")->get()->contains(fn (Record $i): bool => filled($i->get('approve'))));
        abort_unless($shown, 404);

        return SyncController::show($file, true);
    }

    private function order(string $token): Record
    {
        abort_unless((bool) preg_match('/^[A-Za-z0-9]{20,40}$/D', $token), 404);
        $order = Record::withoutGlobalScopes()->where(['token' => $token, 'kind' => 'order', 'removed' => false])->firstOrFail();
        Tenant::use(Shop::findOrFail($order->shop_id));

        return $order;
    }

    private function open(string $slug): void
    {
        $shop = Shop::where('slug', $slug)->firstOrFail();
        Tenant::use($shop);
        abort_unless($this->shop()->get('public') && $shop->allows('showroom') && $shop->isRunning(), 404);
    }

    private function shop(): Record
    {
        return Record::where('kind', 'shop')->firstOrFail();
    }

    /** @return array<string, mixed> */
    private function face(): array
    {
        return ['name' => $this->shop()->get('name'), 'logo' => $this->shop()->get('logo'), 'look' => $this->shop()->get('look')];
    }
}
