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

- **Passo, Bubilet and BiletimGO refuse data-centre addresses.** Tested from Hetzner with a plain script and with a real Chrome: Passo and Bubilet answer with a firewall block either way. They work from a home connection. `node probes/reach.mjs` checks any machine.
- **Those three are refreshed from home.** `node scripts/home-refresh.mjs` on a PC at home opens an SSH session to the server and lends it this connection for one refresh of those sellers, then closes. A scheduled task runs it at logon and every six hours; it does nothing if the last run is under 20 hours old. The server skips those sellers itself (`TEKGISE_SKIP`).
- **No accounts.** A cookie identifies the browser. `/cihazlar` links a second device with a code.
- **Corrections need the admin key** (entered once on `/cihazlar`), except under `pnpm dev` on your own machine. `pnpm ingest key` prints it.
- **Notifications.** "Bildirimleri aç" on `/alarmlar` turns on browser push for that device: new events in your alarms, and price drops or sell-outs on saved events, sent after each refresh. On iPhone the site must first be added to the home screen.
- **Not tested yet:** Telegram alerts.

## Deployed

https://tekgise.bdinc.dev runs on VM 110 (`tekgise`, 10.0.0.30) on pve01, behind a Cloudflare Tunnel.

- Code and data are in `/opt/tekgise`; the services are `tekgise` and `cloudflared`.
- To update: copy the code over, then `pnpm install && pnpm build && systemctl restart tekgise`.
- The server fetches five sellers itself (Biletix, Biletinial, Mobilet, Bugece, İş Sanat) at 05:00. Passo, Bubilet and BiletimGO come in through `scripts/home-refresh.mjs`; if no home PC runs it for four days, their events drop off.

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
