# The connection with geckox.net

The full contract for every tool is `docs/online-tools.md` in the repository of the shop. Product code: `geckox-dorji`.

| `.env` | Meaning |
|---|---|
| `HUB_URL` | the shop, `https://geckox.net` |
| `DORJI_TOOL_SECRET` | the same long random text here and in the `.env` of the shop |
| `APP_URL` | with the folder, `https://geckox.net/dorji` |

Every call between the servers is signed with HMAC-SHA256 over direction, path, time and body (`App\Services\Hub::signature`).

`/login` sends the owner to the shop, which sends them back to `/sso` with a code that works once. The phone app opens the same page in the browser and gets a code that works only with the secret it made itself (`Doors::code`). Staff come in with a code for the device and a PIN.

| Path under `/site/` | What it does |
|---|---|
| `setup`, `setup/save` | the name and kind of the shop, its number, the code of a friend; opens the shop with garments, measures and wages |
| `access-changed`, `sign-out`, `face` | the package is asked again; sessions of the account end; name and pictures for the pages of the shop |
| `admin/branding`, `…/save`, `…/back` | names, titles, colours, the two usual fonts, pictures |
| `admin/channels`, `…/save`, `admin/report` | automatic WhatsApp, SMS and e-mail: off at the start, and then no shop sees a word of them |
| `admin/overview`, `admin/customers`, `admin/customer`, `…/recheck`, `…/suspend`, `admin/settings`, `…/save` | the product as a whole, one customer, support number and referral |

| Entitlement | Used for |
|---|---|
| `platforms` | `android` for the phone app, `web` for the computer |
| `max_users`, `max_branches` | active people, open branches |
| `storage_gb` | pictures and voice notes |
| `orders_month` | new orders in a month |
| `showroom`, `bulk`, `stock` | the public page, uniform orders, cloth and goods |

A number that is missing means not allowed, `null` means no limit. When a package has ended everything can still be read and exported; new orders wait.
