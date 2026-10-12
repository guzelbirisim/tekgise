# tekgişe

*Tek gişe*: one box office. A personal site, for me and a few friends, that searches concerts, theatre, stand-up, festivals and other events across Turkish ticket sellers in one place. It never sells anything; every event links to the seller's own page.

As of 2026-10-12 it holds about 9,000 events from eight sellers, roughly 2,900 of them sold by more than one seller, with 1,700 artists and 1,260 venues.

## Run it

Needs Node 22.13 or newer (for the built-in `node:sqlite`) and pnpm.

```
pnpm install
pnpm ingest list          # every seller's catalogue, about a minute
pnpm ingest detail 9000   # prices, coordinates, descriptions; the first full run takes about an hour and can be stopped and resumed
pnpm dev                  # http://localhost:3000
pnpm test                 # 45 tests
```

Everything lives in one SQLite file, `data/tekgise.db`. It is not in git. Back it up: it holds alerts, saved events, corrections and the admin key. The event data itself can be fetched again.

### Commands

| Command | What it does |
|---|---|
| `pnpm ingest list` | Cheap pass: every seller's catalogue, then rebuild |
| `pnpm ingest detail [max] [seller]` | Expensive pass: prices and coordinates for up to `max` events per seller, new ones first |
| `pnpm ingest build` | Merge listings into events again |
| `pnpm ingest all [max]` | The full daily refresh: list, detail, genres, build, alerts |
| `pnpm ingest redetail [seller]` | Fetch every event again, after a connector learns a new field |
| `pnpm ingest genres [max]` | Look up missing concert genres on MusicBrainz |
| `pnpm ingest notify` | Send pending alerts to Telegram |
| `pnpm ingest key` | Print the admin key |
| `node scripts/brand.mjs` | Regenerate the logo and icons |
| `node scripts/fixtures.mjs` | Re-capture the test fixtures for the five main sellers |
| `node probes/reach.mjs` | Check from any machine whether each seller answers (no dependencies) |

### Settings

All optional, as environment variables.

| Variable | Meaning |
|---|---|
| `TEKGISE_DB` | Path of the database file. Default `data/tekgise.db` |
| `TEKGISE_GAP_MS` | Pause between requests to one seller. Default 450 (about two a second) |
| `TEKGISE_URL` | Public address of the site, used in Telegram messages and calendar files |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Turn on Telegram delivery of alerts. Written but never run with a real bot |

## Where it can run

**The fetching has to run from a home connection.** Tested on 2026-10-12 with `probes/reach.mjs`: from a Hetzner server, Passo, Bubilet and BiletimGO return 403 on both IPv4 and IPv6, while the same script from a home connection reaches all eight. Those three are about 40% of the listings.

- **Simplest:** run everything on a home PC behind a Cloudflare Tunnel. The site is down when the PC is off.
- **Always on:** fetch and build at home, then copy the database to a server that only serves the site. The copy step is not built.

Only `pnpm dev` has been run. `pnpm build` and the production server are untested.

## Sellers

| Seller | Events | How it is read | Notes |
|---|---|---|---|
| Biletix | 3,680 | Two calls to its search index list everything; price and coordinates come from JSON embedded in each event page | Publishes no price for a few hundred sessions |
| Bubilet | 5,180 city pages | Sitemap, then structured data on each page | The slow one: every event is a page fetch |
| Passo | 1,140 | Its site's own JSON API: one listing call, one detail call per event | Sends 0, 0 as coordinates for some venues |
| Biletinial | 550 | Category listings give every session; the event page gives price and coordinates | Stand-up is only reachable as "event group" 311. Its sold-out detection is a guess that was never seen on a real sold-out page |
| BiletimGO | 965 | One calendar page lists everything; each event page has structured data | No coordinates |
| Mobilet | 315 | Its site's own search call, then each event page | An undocumented endpoint |
| Bugece | 170 | Documented public API | The only seller with one |
| İş Sanat | 36 | Open REST API | No prices; its pages send you to Biletix to buy |

**Biletino** is left out: it answers 403 to scripts and to a normal headless browser alike.

Devlet Tiyatroları, Devlet Opera ve Balesi, CSO and AKM sell through Biletinial, so they are covered. Venue sites link to the sellers above, so adding them would only create duplicates.

A seller whose listing suddenly comes back under half its usual size is treated as broken: its old events are kept and `/durum` shows a warning.

## How it works

```
connectors (one per seller)  ->  listings (one row per session per seller)  ->  build  ->  events  ->  search + site
```

### Ingest

- A **listing pass** is cheap and runs for every seller. A **detail pass** fetches one event at a time, new events first, then anything not checked for 72 hours.
- The server runs the full refresh itself every day at 05:00 (`server/tasks/refresh.ts`), so only while the site is up.
- Past sessions are dropped, and so is anything a seller has not listed for four days.

### Merging

Two listings from different sellers are the same session when they share the day, start within 90 minutes, are in the same city, have matching titles, and are at the same venue.

- **Titles** are compared after Turkish-aware folding and dropping filler such as "konseri" or "oyunu", so "Duman" matches "Duman Konseri".
- **Venues** match on a shared distinctive word in the name, on an abbreviation ("HOP Sahne" is "House Of Performance"), or on coordinates within 1.2 km. Names beat coordinates, because sellers get coordinates wrong more often. Coordinates outside Turkey and Cyprus are ignored.
- **Concerts and stand-up** also merge when the name and hour match exactly but the sellers disagree on the hall, since one act cannot be on two stages. Plays do not, because the same play does run in two theatres at once.
- **Hand corrections** always win: pairs that must be merged, pairs that must never be.

On top of the merged events, the build also works out:

- **Category**, from the seller's label, then what other sellers said, then title keywords, then what the same act is filed under elsewhere. Hand-picked categories override all of it.
- **Artists and venues**, with placeholder performers ("Sanatçı", organiser names, the event's own title) filtered out.
- **Suspect prices**: a price under 35% of what other sellers ask for the same session is flagged and left out of the event's price. It is usually an add-on, not the ticket.
- **Permanent attractions**: something open on most days over two weeks or more (a museum, a theme park) is kept out of the day-by-day lists.
- **Changes since the last build**: price drops and rises, sell-outs, back on sale, a new seller.

### Search

- SQLite FTS5 with a trigram index over the folded title, performers, venue and city.
- A word that matches nothing is replaced by the nearest known word ("sezn" becomes "sezen"), and the page says so.
- Every filter option carries a count computed against the other active filters.

## The site

| Page | What it is |
|---|---|
| `/` | Search. The headline is the filter ("Bu hafta sonu İstanbul'da konser"). With nothing chosen it opens on shelves: this weekend, same ticket at different prices, newly added, open every day |
| `/e/{id}` | One event: every date as a ticket, one row per seller with price and a link to buy, description, change history, "Takvime ekle" |
| `/sanatci/{slug}`, `/mekan/{slug}` | An artist's or a venue's upcoming events, with an alarm button |
| `/alarmlar` | Saved searches and what was added to them since you last looked |
| `/kaydedilenler` | Saved events, their recent price and availability changes, and a calendar feed address |
| `/cihazlar` | This browser's link code, linking a second device, entering the admin key |
| `/durum` | Per-seller health and counts |
| `/duzeltmeler` | Uncategorised events for one-tap filing, and every correction with undo |

- **Filters**: several cities, date presets and a 14-day strip, categories and sub-categories, İstanbul side and district, price ceiling, seller, only multi-seller, only where sellers differ in price, sold-out, map view. The whole state is in the URL.
- **Remembered in the browser**: chosen cities, recent searches, and the last six filter combinations.
- **No accounts.** A cookie points at a profile; a profile's eight-character code links another device to it. Saved events and alerts belong to the profile.
- **Corrections need the admin key**, except from the machine the site runs on.
- **Calendar**: `/takvim/{eventId}.ics?t={start}` for one session, `/takvim/kaydedilenler/{code}.ics` as a feed of saved events.

## Code

| Path | What is in it |
|---|---|
| `core/connectors.ts`, `core/connectors-extra.ts` | One connector per seller |
| `core/db.ts` | Schema and the write side |
| `core/build.ts` | The merge step |
| `core/query.ts`, `core/extras.ts` | Search, event pages, shelves, map, calendar, status |
| `core/admin.ts`, `core/profile.ts` | Corrections; profiles, saved events, the admin key |
| `core/ingest.ts`, `core/cli.ts` | The refresh steps and the command line |
| `core/text.ts`, `core/categories.ts` | Turkish text handling; the category tree and its rules |
| `server/` | API routes, calendar routes, the scheduled refresh |
| `app/` | The site (Nuxt 4, Vue, TypeScript, plain CSS) |
| `test/` | Text and category rules, the merge step on a throwaway database, every connector against a saved real response |
| `probes/` | One-off scripts used to investigate sellers and audit the data |
| `research/` | The research this was built from |

## Known gaps

- **Concert genres**: about a third of concerts have none. The MusicBrainz lookup found a genre for 18 of 159 artists.
- **Districts** exist only where a seller's address names one, about 2,500 events.
- **Duplicates**: around 60 groups of same-title, same-hour events are still separate, mostly where sellers genuinely disagree on the venue. The merge tool on the event page fixes them one at a time.
- **Search** corrects single misspelt words; it does not rank by relevance.
- **Telegram alerts** and the **production build** are untested.

## Research

Written before and during the build; the numbers in them are from the day they were written.

| File | What is in it |
|---|---|
| [research/05-probe-results.md](research/05-probe-results.md) | What worked when the first five sellers were tested from a script |
| [research/01-major-sources.md](research/01-major-sources.md) | Technical recon of Biletix, Bubilet and Biletinial |
| [research/02-other-sources-and-competitors.md](research/02-other-sources-and-competitors.md) | Other Turkish sellers and venues, global event APIs, and the sites that already do this (BiletTakvimi, BiletLink, NeYapsak) |
| [research/04-categories-filters-design.md](research/04-categories-filters-design.md) | The category tree, the filter and search design, and the page design references |
| [research/03-legal-and-business.md](research/03-legal-and-business.md) | Legal and commercial background, kept in case this ever goes public |
