# tekgişe

*Tek gişe*: one box office. A personal site that searches concerts, theatre, stand-up and other events across Turkish ticket sellers in one place. It sells nothing; every event links to the seller's own page.

Sellers: Biletix, Bubilet, Passo, Biletinial, BiletimGO, Mobilet, Bugece, İş Sanat.

## Run it

Needs Node 22.13+ and pnpm.

```
pnpm install
pnpm ingest list          # every seller's catalogue, about a minute
pnpm ingest detail 9000   # prices and details; about an hour the first time, resumable
pnpm dev                  # http://localhost:3000
pnpm test
```

After that, the site refreshes itself every day at 05:00 while it is running. `pnpm ingest all` does the same by hand.

Data lives in `data/tekgise.db` (SQLite, not in git). Back it up: it holds your alerts, saved events and corrections.

## Good to know

- **Fetch from a home connection.** Passo, Bubilet and BiletimGO return 403 to data-centre addresses. `node probes/reach.mjs` checks any machine.
- **No accounts.** A cookie identifies the browser. `/cihazlar` links a second device with a code.
- **Corrections need the admin key** (entered once on `/cihazlar`), except under `pnpm dev` on your own machine. `pnpm ingest key` prints it.
- **Not tested yet:** the production build (`pnpm build`) and Telegram alerts.

## Pages

| Page | What it is |
|---|---|
| `/` | Search and filters |
| `/e/{id}` | One event: dates, sellers, prices |
| `/sanatci/{slug}`, `/mekan/{slug}` | Artist and venue |
| `/alarmlar` | Saved searches and what is new in them |
| `/kaydedilenler` | Saved events |
| `/durum` | Seller health |
| `/duzeltmeler` | Fix categories, merge or split events |

## Code

| Path | What is in it |
|---|---|
| `core/` | Connectors, the merge step, search, command line |
| `server/` | API routes and the daily refresh |
| `app/` | The site (Nuxt 4, Vue, TypeScript) |
| `test/` | Tests, with a saved real response per seller |
| `probes/`, `research/` | Investigation scripts and the research behind the project |
