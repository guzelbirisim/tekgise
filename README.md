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
- **Optional relay.** Run `node scripts/home-proxy.mjs <tailscale-ip>` on a device at home and set `TEKGISE_RELAY=http://<tailscale-ip>:8899` on the server; requests to those three sellers then leave from home.
- **No accounts.** A cookie identifies the browser. `/cihazlar` links a second device with a code.
- **Corrections need the admin key** (entered once on `/cihazlar`), except under `pnpm dev` on your own machine. `pnpm ingest key` prints it.
- **Not tested yet:** Telegram alerts.

## Deployed

https://tekgise.bdinc.dev runs on VM 110 (`tekgise`, 10.0.0.30) on pve01, behind a Cloudflare Tunnel.

- Code and data are in `/opt/tekgise`; the services are `tekgise` and `cloudflared`.
- To update: copy the code over, then `pnpm install && pnpm build && systemctl restart tekgise`.
- With no relay set, that server fetches five sellers (Biletix, Biletinial, Mobilet, Bugece, İş Sanat).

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
