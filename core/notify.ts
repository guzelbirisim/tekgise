// Tells people what changed after a refresh.
//
// - Alarms: events added since the alarm last reported. Sent as a browser push to the alarm's owner and,
//   when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set, as a Telegram message (every alarm, to that one chat).
// - Saved events: price drops, sell-outs, returns to sale and new sellers. Browser push only.
//
// Either way the site shows the same things on /alarmlar and /kaydedilenler; this is only the nudge.
import { db } from './db.ts'
import { pushTo } from './push.ts'
import { paramsFromQuery, searchEvents } from './query.ts'

const lira = (n: string) => `₺${Math.round(Number(n)).toLocaleString('tr-TR')}`
const when = (start: string) => `${start.slice(8, 10)}.${start.slice(5, 7)}`

function changeLine(c: { title: string, kind: string, old: string, new: string }): string {
  switch (c.kind) {
    case 'price_drop': return `${c.title}: ${lira(c.old)} → ${lira(c.new)}`
    case 'sold_out': return `${c.title}: tükendi`
    case 'back': return `${c.title}: yeniden satışta`
    default: return `${c.title}: yeni satıcı`
  }
}

async function telegram(text: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID
  if (!token || !chat) return false
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }) })
  return res.ok
}

export async function notify() {
  const base = (process.env.TEKGISE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
  const d = db()
  const now = new Date().toISOString()
  let alarms = 0, pushes = 0, telegrams = 0

  for (const a of d.prepare('select id, device, label, query, created_at, notified_at from alerts').all() as any[]) {
    const found = searchEvents({ ...paramsFromQuery(JSON.parse(a.query)), seenAfter: a.notified_at ?? a.created_at, sort: 'new', size: 10, facets: false })
    if (!found.total) continue
    alarms++
    const items = found.items as any[]
    const names = items.slice(0, 3).map(e => `${e.title} (${when(e.nextStart)}${e.city ? `, ${e.city}` : ''})`).join(' · ')
    pushes += await pushTo(a.device, { title: `${a.label}: ${found.total} yeni etkinlik`, body: found.total > 3 ? `${names} ve ${found.total - 3} tane daha` : names, url: '/alarmlar', tag: `alarm-${a.id}` })
    const lines = items.map(e => `• ${e.title}: ${when(e.nextStart)} ${e.nextStart.slice(11)}, ${e.city ?? ''}\n  ${base}/e/${e.id}`)
    if (await telegram(`${a.label}: ${found.total} yeni etkinlik\n\n${lines.join('\n')}`)) telegrams++
    // Marked as reported whether or not anything was delivered: the site itself still shows them as new.
    d.prepare('update alerts set notified_at = ? where id = ?').run(now, a.id)
  }

  // Saved events: one message per profile, covering everything that changed since the last time this ran.
  const since = (d.prepare(`select value from meta where key = 'changes_notified_at'`).get() as { value: string } | undefined)?.value ?? now
  const changes = d.prepare(`select f.profile, c.event_id as id, c.title, c.kind, c.old, c.new from event_changes c join favorites f on f.event_id = c.event_id
    where c.at > ? and c.kind in ('price_drop', 'sold_out', 'back', 'new_seller') order by c.at desc`).all(since) as any[]
  for (const [profile, list] of Map.groupBy(changes, c => c.profile as string)) {
    const body = list.slice(0, 3).map(changeLine).join(' · ') + (list.length > 3 ? ` ve ${list.length - 3} değişiklik daha` : '')
    pushes += await pushTo(profile, { title: 'Kaydettiklerinde değişiklik var', body, url: list.length === 1 ? `/e/${list[0].id}` : '/kaydedilenler', tag: 'saved-changes' })
  }
  d.prepare(`insert or replace into meta (key, value) values ('changes_notified_at', ?)`).run(now)

  return { alarms, pushes, telegrams, savedChanges: changes.length }
}
