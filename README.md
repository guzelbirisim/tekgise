# tekgişe

*Tek gişe*, "one box office": search concerts, theatre, stand-up and other events across Turkish ticket sellers in one place. It sells nothing. Every event links to the seller's own page.

Sellers: Biletix, Bubilet, Passo, Biletinial, BiletimGO, Mobilet, Bugece, İş Sanat.

## Run

Needs Node 22.13+ and pnpm.

```sh
pnpm install
pnpm ingest list          # every seller's catalogue (~1 min)
pnpm ingest detail 9000   # prices and details (~1 h the first time, resumable)
pnpm dev                  # http://localhost:3000
pnpm test
```

While running, the site refreshes itself daily at 05:00. `pnpm ingest all` does the same by hand. Bubilet limits requests, so its events are read all day at the fastest pace it accepts (`core/trickle.ts`).

Data lives in `data/tekgise.db` (SQLite). It holds alerts, saved events and corrections, so back it up.

## Configuration

All optional.

| Variable | Purpose |
|---|---|
| `TEKGISE_URL` | Public URL of the site, used in links and notifications |
| `TEKGISE_DB` | Database path (default `data/tekgise.db`) |
| `TEKGISE_RELAY`, `TEKGISE_RELAY_HOSTS` | HTTP proxy, and the seller hosts that should use it |
| `TEKGISE_GEOCODER` | Nominatim address for finding halls no seller located, e.g. `https://nominatim.openstreetmap.org`; unset means off. Read its [usage policy](https://operations.osmfoundation.org/policies/nominatim/) first |
| `TEKGISE_ONLY`, `TEKGISE_SKIP` | Comma-separated sellers to include or leave out |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Also send alerts to Telegram (untested) |

## Features

- **No accounts.** A cookie identifies the browser, and `/cihazlar` links a second device with a code.
- **Alerts and push notifications.** Saved searches on `/alarmlar` notify you of new events. Saved events notify you of price drops and sell-outs. On iPhone, add the site to the home screen first.
- **Corrections.** `/duzeltmeler` fixes categories and merges or splits events. It needs the admin key (`pnpm ingest key`), except under `pnpm dev`.

## Code

| Path | Contents |
|---|---|
| `core/` | Seller connectors, merging, search, CLI |
| `server/` | API routes and the daily refresh |
| `app/` | The site (Nuxt 4, Vue, TypeScript) |
| `test/` | Tests, with a saved real response per seller |

## License

[MIT](LICENSE)
