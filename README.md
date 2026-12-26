# দর্জি ও টেইলার্স (Dorji & Tailors)

দর্জি, টেইলার্স, লেডিস টেইলার্স ও বুটিকের মাপ, অর্ডার, কারিগর ও টাকার খাতা। মোবাইল অ্যাপ ও ক্লাউড একই অ্যাকাউন্টে চলে, ইন্টারনেট ছাড়াও কাজ হয়। GeckoX-এর একটি অনলাইন টুল, প্রোডাক্ট কোড `geckox-dorji`, ঠিকানা `https://geckox.net/dorji`।

| কোথায় | কী |
|---|---|
| `app/`, `routes/`, `database/` | Laravel 13: সিঙ্ক, অধিকার, পাবলিক পেজ, geckox.net-এর সাথে সংযোগ |
| `ui/` | React ও Vite: মোবাইল, ডেস্কটপ, ট্র্যাকিং ও শোরুম। `ui/android` অ্যাপ |
| `ui/src/design/tokens.css` | রং, ফন্ট, মাপ ও ফাঁকা জায়গা, এক জায়গায় |
| `resources/fonts.json` | সব ফন্টের তালিকা, সার্ভার ও অ্যাপ দুটোর জন্য |
| `resources/garments.json` | রেডি পোশাক, মাপের ঘর, স্টাইল, দাম ও মজুরি |
| `app/Support/Kinds.php` | কোন ধরনের তথ্যে কী থাকে, কে দেখে, কে লেখে |
| [FEATURES.md](FEATURES.md) | ফিচারের তালিকা |
| [docs/deploy-bn.md](docs/deploy-bn.md) | সার্ভারে বসানো, ব্যাকআপ |
| [docs/app-bn.md](docs/app-bn.md) | Android অ্যাপ বানানো |
| [docs/hub.md](docs/hub.md) | geckox.net-এর সাথে সংযোগ |

## নিজের কম্পিউটারে

```bash
composer install && cp .env.example .env && php artisan key:generate
php artisan migrate
cd ui && npm ci && npm run build
```

## যাচাই

```bash
vendor/bin/pint --test && php artisan test
cd ui && npm test && npm run build
```

`public/build` রিপোতেই থাকে, কারণ সার্ভারে Node নেই। `ui/` বদলালে `npm run build` চালিয়ে দুটো একসাথে কমিট করুন।
