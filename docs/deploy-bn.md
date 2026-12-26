# সার্ভারে বসানোর নিয়ম (Hostinger)

অ্যাপটি `https://geckox.net/dorji` ঠিকানায় চলে। PHP 8.3 ও MySQL লাগে। Node, সারাক্ষণ চলা worker বা websocket লাগে না।

## প্রথমবার

1. License Panel-এর পরিবর্তন মার্জ করে তার ডেটাবেস আপডেট দিন।
2. GeckoX Business Hub-এর পরিবর্তন মার্জ করে `php artisan migrate --force` চালান। প্রোডাক্টটি তখনো লুকানো থাকে। তার `.env`-এ `DORJI_TOOL_SECRET` দিন (`openssl rand -hex 32`), তারপর `php artisan config:cache`।
3. এই অ্যাপের জন্য আলাদা MySQL ডেটাবেস ও একই নামের ইউজার বানান।
4. SSH দিয়ে:

```bash
cd ~/domains/geckox.net
git clone <এই রিপোর ঠিকানা> dorji-app
cd dorji-app
DORJI_DB=… DORJI_DB_PASS=… php deploy/configure.php ~/domains/geckox.net/geckox/.env
sh deploy/install.sh
php artisan dorji:check
```

`configure.php` ডেটাবেসের নতুন পাসওয়ার্ড ও `APP_KEY` নিজে বানায়, কোথাও দেখায় না। `APP_KEY` আলাদা নিরাপদ জায়গায় লিখে রাখুন, এটি হারালে ব্যাকআপ খোলা যাবে না।

`dorji:check`-এ `LOOK` থাকলে নিচেই লেখা থাকে কী করতে হবে। হোস্টিং ডেটাবেসে trigger বানাতে না দিলে "The database locks the ledgers" লাইনে `LOOK` আসবে; অ্যাপ তবুও টাকার খাতা বদলাতে বা মুছতে দেয় না।

## Cron

নতুন cron job নয়। geckox.net-এর একমাত্র master cron-এর `geckox-cron/apps.conf` ফাইলে একটি লাইন:

```
dorji|/opt/alt/php83/usr/bin/php|/home/<user>/domains/geckox.net/dorji-app|120|artisan schedule:run
```

তারপর `run.sh check`। এতেই চলে: সকাল ৮টার খবর, অটো মেসেজ (চালু থাকলে), রেফারেলের কুপন, পুরনো জিনিস মোছা ও ভোর ৩:২৫-এর ব্যাকআপ।

## ব্যাকআপ ও ফেরত আনা

প্রতিদিন পুরো ডেটাবেস `APP_KEY` দিয়ে তালাবদ্ধ হয়ে `storage/app/backups`-এ জমা হয়। হাতে: `php artisan dorji:backup`। ছবি ও ভয়েস এতে থাকে না, `storage/app` আলাদা কপি করুন। ফেরত আনতে নতুন খালি ডেটাবেসে, একই `APP_KEY` দিয়ে:

```bash
php artisan migrate --force
php artisan dorji:restore storage/app/backups/<ফাইলের নাম>
```

## নতুন সংস্করণ

```bash
cd ~/domains/geckox.net/dorji-app
php artisan dorji:backup
git pull && sh deploy/install.sh
php artisan dorji:check
```

## অ্যাডমিনে কোথায় কী

Hub-এর Admin, Catalog, Software, **Dorji & Tailors**: নাম, লোগো, আইকন, রং, ফন্ট (Branding), দাম ও ট্রায়াল (Prices), অটো WhatsApp/SMS/ইমেইল (Channels), কাস্টমার, রিপোর্ট, অ্যাপের ফাইল (Releases), সাপোর্ট নম্বর ও রেফারেল (Settings)। প্রোডাক্ট চালু বা বন্ধ: Catalog, Products।
