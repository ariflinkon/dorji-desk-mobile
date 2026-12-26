# Android অ্যাপ

অ্যাপের ভেতরে `ui/`-এর একই পাতা থাকে, তাই নেট ছাড়াও খোলে। সার্ভারের ঠিকানা `ui/.env.app`-এ।

## বানানো

GitHub-এ "phone app" workflow নিজে চলে এবং পরীক্ষার APK দেয়। রিপোর Secrets-এ চাবি থাকলে সই করা APK ও Play Store-এর AAB-ও দেয়:

| Secret | কী |
|---|---|
| `ANDROID_KEYSTORE` | keystore ফাইল, base64 করা |
| `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD` | পাসওয়ার্ড |
| `ANDROID_KEY_ALIAS` | চাবির নাম |

Keystore কখনো রিপোতে রাখবেন না। এটি হারালে পুরনো অ্যাপের ওপর নতুন সংস্করণ বসবে না।

নিজের কম্পিউটারে (Node 24, Java 21, Android SDK):

```bash
cd ui && npm ci && npm run app -- android
cd android && KEYSTORE_FILE=… KEYSTORE_PASSWORD=… KEY_ALIAS=… KEY_PASSWORD=… BUILD_NUMBER=2 ./gradlew assembleRelease bundleRelease
```

প্রতিবার `BUILD_NUMBER` আগের চেয়ে বড় হতে হবে।

## নাম, রং বা আইকন বদলালে

অ্যাপের ভেতরের নাম, লোগো ও রং সাথে সাথে বদলায়। ফোনের স্ক্রিনের নাম ও আইকন APK-র অংশ, তাই workflow আবার চালাতে হয়; `ui/brand.mjs` নতুন নাম ও আইকন নিজে নিয়ে আসে।

## সবার কাছে দেওয়া

Hub-এর Admin, Catalog, Software, Dorji & Tailors, **Releases**-এ APK দিন। প্রোডাক্টের পাতায় ডাউনলোড বাটন আসে: `https://geckox.net/downloads/geckox-dorji/android`।
