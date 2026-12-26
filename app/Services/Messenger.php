<?php

namespace App\Services;

use App\Exceptions\Refused;
use App\Models\Message;
use App\Models\Record;
use App\Models\Shop;
use App\Support\Phone;
use App\Support\Platform;
use App\Support\Sums;
use App\Support\Tenant;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Automatic messages. A channel works only when a super admin switched it on for the product and for the package of the shop, up to the
 * number a month. SMS and WhatsApp go through accounts of this product, never through a phone or number of the shop.
 */
class Messenger
{
    /** Writes a message down to be sent by `dorji:messages`. */
    public function queue(string $channel, string $event, string $address, string $body, ?string $ref = null): Message
    {
        $shop = Tenant::shop();
        $rule = $channel === 'share' ? null : (Platform::allowed($shop)[$channel] ?? null);
        if ($rule === null) {
            throw new Refused('NOT_FOUND', 'পাওয়া যায়নি।', 'Not found.', 404); // no hint that it exists
        }

        return DB::transaction(function () use ($shop, $rule, $channel, $event, $address, $body, $ref): Message {
            Shop::whereKey($shop->id)->lockForUpdate()->first();  // two at once cannot pass the quota together
            $month = now()->format('Y-m');
            if ($rule['quota'] !== null && Message::where(['channel' => $channel, 'month' => $month])->whereNotIn('state', ['failed', 'test'])->count() >= $rule['quota']) {
                throw new Refused('QUOTA', 'এই মাসের মেসেজের সীমা শেষ।', 'The messages of this month are used up.', 429);
            }
            $parts = $channel === 'sms' ? self::parts($body) : 1;
            $test = $rule['mode'] === 'test';

            return Message::create(['id' => (string) Str::uuid(), 'channel' => $channel, 'event' => $event, 'address' => $address, 'body' => $body, 'parts' => $parts, 'cost' => $test ? 0 : $parts * $rule['cost'],
                'state' => $test ? 'test' : 'queued', 'month' => $month, 'ref_id' => $ref]);
        });
    }

    /** The first words of a message until the shop writes its own under Settings. The app has the same list in ui/src/lib/texts.ts. */
    public const TEXTS = [
        'confirm' => "{name}, আপনার অর্ডার নেওয়া হয়েছে।\nমেমো: {memo}\nডেলিভারি: {date}\nমোট ৳{total}, বাকি ৳{due}\nঅবস্থা দেখুন: {link}\n{shop}",
        'trial' => "{name}, আপনার পোশাক ট্রায়ালের জন্য রেডি। মেমো: {memo}\nসময় করে এসে দেখে যান।\n{shop}",
        'ready' => "{name}, আপনার পোশাক রেডি। মেমো: {memo}\nবাকি ৳{due}\nঅবস্থা দেখুন: {link}\n{shop}",
    ];

    /** A new order. */
    public function confirm(Record $order): void
    {
        in_array($order->get('type', 'new'), ['new', 'alteration'], true) && $order->get('status', 'open') === 'open' && $this->auto('confirm', $order);
    }

    /** Told once, when the last garment of the order got there. */
    public function stage(Record $order): void
    {
        $stages = Record::where(['parent' => $order->id, 'kind' => 'item', 'removed' => false])->get()->map(fn (Record $i) => $i->get('stage', 'new'))->unique();
        foreach (['trial' => ['trial'], 'ready' => ['ready', 'done']] as $event => $there) {
            $stages->contains($event) && $stages->diff($there)->isEmpty() && $this->auto($event, $order);
        }
    }

    /** SMS, WhatsApp or nothing, as the shop may. Never in the way of the work it belongs to. */
    public function auto(string $event, Record $order): void
    {
        try {
            $channels = array_intersect(['whatsapp', 'sms'], array_keys(Platform::allowed(Tenant::shop())));
            $customer = $channels === [] ? null : Record::where('kind', 'customer')->find($order->get('customer_id'));
            $phone = Phone::clean($customer?->get('phone'));
            foreach ($phone === null ? [] : $channels as $channel) {
                Message::where(['ref_id' => $order->id, 'event' => $event, 'channel' => $channel])->exists() || $this->queue($channel, $event, $phone, self::text($event, $order, $customer), $order->id);
            }
        } catch (Refused) {
            // The month is used up. The shop sees that in its settings.
        } catch (Throwable $e) {
            Log::error($e);
        }
    }

    public static function text(string $event, Record $order, Record $customer): string
    {
        $shop = Record::where('kind', 'shop')->first();
        $sums = Sums::order($order);

        return strtr($shop?->get('texts')[$event] ?? self::TEXTS[$event], ['{name}' => $customer->get('name'), '{memo}' => $order->get('memo'), '{date}' => $order->get('due') ? date('d/m/Y', strtotime($order->get('due'))) : '', '{total}' => $sums['total'],
            '{due}' => max(0, $sums['due']), '{link}' => url('t/'.$order->token), '{shop}' => $shop?->get('name') ?? Tenant::shop()->name]);
    }

    /** @param list<Message> $messages */
    public function deliver(iterable $messages): int
    {
        $sent = 0;
        foreach ($messages as $message) {
            try {
                match ($message->channel) {
                    'sms' => $this->sms($message),
                    'whatsapp' => $this->whatsapp($message),
                    'email' => $this->email($message),
                };
                $message->update(['state' => 'sent', 'body' => '']);
                $sent++;
            } catch (Throwable $e) {
                $message->update(['state' => 'failed', 'cost' => 0, 'reason' => Str::limit($e->getMessage(), 190)]);
            }
        }

        return $sent;
    }

    /** How many SMS a text is: Bangla letters take 70 in one and 67 in each of several. */
    public static function parts(string $text): int
    {
        $length = mb_strlen($text);
        [$one, $more] = preg_match('/^[\x00-\x7F]*$/', $text) ? [160, 153] : [70, 67];

        return $length <= $one ? 1 : (int) ceil($length / $more);
    }

    // ------------------------------------------------------------------ carriers

    /** @return array<string, mixed> with the key readable */
    private static function carrier(string $name): array
    {
        $account = (Platform::get('carriers') ?? [])[$name] ?? [];
        if (blank($account['key'] ?? null)) {
            throw new RuntimeException('The account of this channel is not set up.');
        }

        return ['key' => Crypt::decryptString($account['key'])] + $account;
    }

    private function sms(Message $message): void
    {
        $account = self::carrier('sms');
        parse_str((string) $account['fields'], $fields);
        $fields = array_map(fn ($value): string => strtr((string) $value, ['{key}' => $account['key'], '{sender}' => $account['sender'] ?? '', '{to}' => '88'.$message->address, '{text}' => $message->body]), $fields);
        $answer = $account['method'] === 'GET' ? Http::timeout(15)->get($account['url'], $fields) : Http::timeout(15)->asForm()->post($account['url'], $fields);
        if (! $answer->successful() || (filled($account['ok'] ?? null) && ! str_contains($answer->body(), $account['ok']))) {
            throw new RuntimeException('The SMS company said no: '.Str::limit(str_replace($account['key'], '…', $answer->body()), 120));
        }
    }

    private function whatsapp(Message $message): void
    {
        $account = self::carrier('whatsapp');
        // A variable of a template may not hold line breaks.
        Http::timeout(15)->withToken($account['key'])->post("https://graph.facebook.com/v26.0/{$account['phone_id']}/messages", [
            'messaging_product' => 'whatsapp', 'to' => '88'.$message->address, 'type' => 'template',
            'template' => ['name' => $account['template'], 'language' => ['code' => $account['language'] ?: 'bn'], 'components' => [['type' => 'body', 'parameters' => [['type' => 'text', 'text' => preg_replace('/\s*\n\s*/', ' । ', $message->body)]]]]],
        ])->throw();
    }

    private function email(Message $message): void
    {
        $shop = Shop::findOrFail($message->shop_id);
        $answer = app(Hub::class)->call('messages', ['user' => $shop->hub_user_id, 'license' => $shop->access['license'] ?? '', 'messages' => [
            ['id' => $message->id, 'channel' => 'email', 'to' => $message->address, 'subject' => $shop->name, 'body' => $shop->name."\n\n".$message->body],
        ]], 15);
        $state = $answer['messages'][0] ?? null;
        if (in_array($state['state'] ?? 'failed', ['failed', 'refused'], true)) {
            throw new RuntimeException((string) ($state['reason'] ?? 'NOT_ACCEPTED'));
        }
    }
}
