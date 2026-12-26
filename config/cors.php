<?php

// The pages of the website come from the same place as the API and need none of this. Only the phone app asks from its own address,
// with a key in a header and never with a cookie, so no other website can use what a browser is signed in to.
return [
    'paths' => ['api/*', 'brand/*', 'mark/*'],
    'allowed_methods' => ['GET', 'POST', 'DELETE'],
    'allowed_origins' => ['https://localhost', 'capacitor://localhost'],
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['Accept', 'Authorization', 'Content-Type', 'X-Dorji', 'X-Dorji-App', 'X-Dorji-Device', 'X-Dorji-Phone'],
    'exposed_headers' => [],
    'max_age' => 86400,
    'supports_credentials' => false,
];
