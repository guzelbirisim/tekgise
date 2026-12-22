// Ingest runner.
//   pnpm ingest list                 cheap pass: every seller's catalogue
//   pnpm ingest detail [max] [src]   expensive pass: prices and coordinates, up to `max` events per seller
//   pnpm ingest build                merge listings into events
//   pnpm ingest all [max]            the full refresh the server also runs every morning
//   pnpm ingest trickle              one small batch from the sellers that limit requests (the server does this every 20 minutes)
//   pnpm ingest key                  print the admin key that unlocks corrections from other devices
//   pnpm ingest notify               send pending alerts to Telegram
//   pnpm ingest genres [max]         look up genres for artists no seller labelled
//   pnpm ingest redetail [src]       fetch every event's detail again (after a connector learns a new field)
import { build } from './build.ts'
import { db } from './db.ts'
import { lookUpGenres } from './genres.ts'
import { detail, list, log, refresh } from './ingest.ts'
import { notify } from './notify.ts'
import { adminKey } from './profile.ts'
import { trickle } from './trickle.ts'

const [cmd = 'all', a, b] = process.argv.slice(2)
db()
if (cmd === 'list') { await list(a); log('built', build()) }
else if (cmd === 'detail') { await detail(Number(a) || 200, b); log('built', build()) }
else if (cmd === 'trickle') { log(await trickle()) }
else if (cmd === 'build') { log('built', build()) }
else if (cmd === 'all') { log(await refresh(Number(a) || undefined)) }
else if (cmd === 'genres') { log('genres', await lookUpGenres(Number(a) || 300)); log('built', build()) }
else if (cmd === 'redetail') { db().prepare('update fetches set fetched_at = null').run(); await detail(99999, a); log('built', build()) }
else if (cmd === 'key') { console.log('Yönetici anahtarı:', adminKey(), '\nBaşka bir cihazda /yonetici sayfasına gir ve bu anahtarı yaz.') }
else if (cmd === 'notify') { log('alerts', await notify()) }
else { console.error('unknown command', cmd); process.exit(1) }
