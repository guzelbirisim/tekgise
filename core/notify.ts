// Optional Telegram delivery for alerts. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to turn it on;
// TEKGISE_URL is the address the links should point at. Without them, alerts still show on the site.
import { db } from './db.ts'
import { paramsFromQuery, searchEvents } from './query.ts'

export async function notify() {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID
  if (!token || !chat) return 'telegram not configured'
  const base = (process.env.TEKGISE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
  const d = db()
  let sent = 0
  for (const a of d.prepare('select id, label, query, created_at, notified_at from alerts').all() as any[]) {
    const found = searchEvents({ ...paramsFromQuery(JSON.parse(a.query)), seenAfter: a.notified_at ?? a.created_at, sort: 'new', size: 10 })
    if (!found.total) continue
    const lines = (found.items as any[]).map(e => `• ${e.title}: ${e.nextStart.slice(8, 10)}.${e.nextStart.slice(5, 7)} ${e.nextStart.slice(11)}, ${e.city ?? ''}\n  ${base}/e/${e.id}`)
    const text = `${a.label}: ${found.total} yeni etkinlik\n\n${lines.join('\n')}`
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }) })
    if (!res.ok) return `telegram refused: ${res.status}`
    d.prepare('update alerts set notified_at = ? where id = ?').run(new Date().toISOString(), a.id)
    sent++
  }
  return `sent ${sent}`
}
