<?php

return [
    // The product code in the shop and on the licence server. Never shown to customers.
    'code' => 'geckox-dorji',

    // The website that keeps accounts, sign-in (Google, Facebook, e-mail) and packages. See docs/hub.md.
    'hub' => [
        'url' => env('HUB_URL', 'https://geckox.net'),
        'secret' => env('DORJI_TOOL_SECRET'),
        'fresh_minutes' => 15,
    ],

    // The name and colours until a super admin saves others on the Branding page.
    'brand' => ['name' => 'দর্জি ও টেইলার্স', 'name_en' => 'Dorji & Tailors', 'colours' => ['main' => '#00585E', 'accent' => '#F5B700', 'deep' => '#003F44', 'ground' => '#F3F6F5', 'ink' => '#14262B']],

    'plans' => ['mobile', 'web', 'both'],

    // The phone app. The id is also the address the browser goes back to after signing in; it is the same in ui/capacitor.config.ts and can never change once the app is in a store.
    'app' => ['id' => 'net.geckox.dorji'],
];
