# tekgişe

**[tekgise.com](https://tekgise.com)**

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

While running, the site refreshes itself daily at 05:00. `pnpm ingest all` does the same by hand. Bubilet limits requests, so its events are read all day at the fastest pace it accepts (`core/trickle.ts`). Events are rebuilt on a thread of their own, so the site keeps answering (`core/rebuild.ts`).

Data lives in `data/tekgise.db` (SQLite). It holds alerts, saved events, corrections, page addresses and past events, so back it up.

Event and venue addresses stay the same from one rebuild to the next, and given-up ones redirect (`core/addresses.ts`). Large posters are shrunk on first use and kept in the system's temporary folder (`core/posters.ts`); Bubilet and Passo shrink their own.

## Configuration

All optional.

| Variable | Purpose |
|---|---|
| `TEKGISE_URL` | Public URL of the site, used in links and notifications |
| `TEKGISE_OLD_HOSTS` | Domains the site used to be at, comma-separated; their pages lead to the same page at `TEKGISE_URL` |
| `TEKGISE_DB` | Database path (default `data/tekgise.db`) |
| `TEKGISE_RELAY`, `TEKGISE_RELAY_HOSTS` | HTTP proxy, and the seller hosts that should use it |
| `TEKGISE_GEOCODER` | Nominatim address for finding halls no seller located, e.g. `https://nominatim.openstreetmap.org`; unset means off. Read its [usage policy](https://operations.osmfoundation.org/policies/nominatim/) first |
| `TEKGISE_ONLY`, `TEKGISE_SKIP` | Comma-separated sellers to include or leave out |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Also send alerts to Telegram (untested) |

## Features

- **No accounts.** A cookie identifies the browser, and `/cihazlar` links a second device with a code.
- **Alerts and push notifications.** Saved searches on `/alarmlar` notify you of new events. Saved events notify you of price drops and sell-outs. On iPhone, add the site to the home screen first.
- **Popularity.** Page opens, ticket clicks, saves and alerts rank events, artists and venues (`core/interest.ts`). Only daily totals are stored, never who. `core/artist-fame.json` gives artists a starting order; `scripts/artist-fame.mjs` renews it.
- **One place per tour.** Sorted by popularity, a show appears once, with a link to its other dates and cities.
- **Unreachable sellers.** When a seller cannot be read, its events stay for two weeks, marked with the day they were last seen. What a working seller drops goes within four days.
- **Artist names.** Sellers also put halls, fairs and play names in the performer field; `core/acts.ts` sorts them out.
- **Privacy.** `/gizlilik` says what is stored about visitors. Running your own copy? Put your own name and server there.
- **Corrections.** `/duzeltmeler` fixes categories and merges or splits events. It opens only on a device where the admin key (`pnpm ingest key`) was entered on `/cihazlar`, and under `pnpm dev`; to everyone else it is a 404.

## Code

| Path | Contents |
|---|---|
| `core/` | Seller connectors, merging, search, CLI |
| `server/` | API routes and the daily refresh |
| `app/` | The site (Nuxt 4, Vue, TypeScript) |
| `test/` | Tests, with a saved real response per seller |

## License

[MIT](LICENSE)

## Deploying

Push to `main`. The server looks at this repository every minute; once GitHub's tests pass for the newest commit, it builds it beside the live site and swaps it in. If the new version does not answer, it goes back by itself and does not try that commit again. It needs no key, and nothing outside can reach in to start it. It waits while the morning refresh runs.

`scripts/deploy.sh` does the same at once, testing on your computer instead; `scripts/deploy.sh --rollback` goes back one version, and the server stays there until the next push. Both need to know where the server is: `git config tekgise.ssh "-J user@jump user@server"`.

The server's side is in `scripts/server`. A push does not update it, because it runs as root. By hand, on the server:

```
useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin tekgise-build
install -m 755 tekgise-deploy /usr/local/sbin/
install -m 644 tekgise-deploy.service tekgise-deploy.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now tekgise-deploy.timer
```

GitHub runs the tests and a build on every push (`.github/workflows/test.yml`) and looks at the live site every 15 minutes (`uptime.yml`).
