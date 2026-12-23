// Mistakes visitors report. Nothing changes by itself: they are listed on /duzeltmeler for whoever may correct.
import { db } from './db.ts'

export const REPORT_KINDS = ['fiyat', 'tarih', 'mekan', 'iptal', 'diger'] as const
const PER_DAY = 10, PER_EVENT = 20, MOST_OPEN = 500

/** Who to count a request against: an IPv6 connection owns a whole /64 and can use a new address every time. */
export function networkOf(address: string, groups = 4): string {
  if (!address.includes(':')) return address
  const [head = '', tail] = address.toLowerCase().split('::')
  const left = head ? head.split(':') : [], right = tail ? tail.split(':') : []
  const all = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return all.slice(0, groups).map(g => g.replace(/^0+(?=.)/, '')).join(':')
}

export type ReportResult = 'ok' | 'invalid' | 'missing' | 'limit'

export function addReport(profile: string, eventId: string, kind: unknown, note: unknown): ReportResult {
  const d = db()
  if (!REPORT_KINDS.includes(kind as any) || (note != null && typeof note !== 'string')) return 'invalid'
  const event = d.prepare('select title from events where id = ?').get(eventId) as { title: string } | undefined
  if (!event) return 'missing'
  const text = String(note ?? '').replace(/[\p{Cc}\p{Cf}]+/gu, ' ').trim().slice(0, 300) || null
  if (kind === 'diger' && !text) return 'invalid'
  const count = (sql: string, ...args: string[]) => (d.prepare(sql).get(...args) as { n: number }).n
  if (count('select count(*) as n from reports where profile = ? and at > ?', profile, new Date(Date.now() - 86400e3).toISOString()) >= PER_DAY) return 'limit'
  // The same visitor saying it again replaces what they said before.
  d.prepare('insert or replace into reports (event_id, kind, profile, title, note, at) values (?, ?, ?, ?, ?, ?)').run(eventId, kind as string, profile, event.title, text, new Date().toISOString())
  // A full list makes room instead of refusing whoever comes next: the oldest about this event, or about the most
  // reported one, so that a flood pushes out itself and not what others said about other events.
  const dropOldest = (id: string, keep: number) => d.prepare('delete from reports where event_id = ?1 and (kind, profile) in (select kind, profile from reports where event_id = ?1 order by at desc limit -1 offset ?2)').run(id, keep)
  dropOldest(eventId, PER_EVENT)
  if (count('select count(*) as n from reports') > MOST_OPEN) {
    const most = d.prepare('select event_id as id, count(*) as n from reports group by event_id order by n desc, min(at) limit 1').get() as { id: string, n: number }
    dropOldest(most.id, most.n - 1)
  }
  return 'ok'
}

export function listReports() {
  const rows = db().prepare(`select r.event_id as id, r.kind, r.note, r.at, coalesce(e.title, r.title) as title, e.venue, e.city, e.first_start as nextStart, e.id is null as gone
    from reports r left join events e on e.id = r.event_id order by r.at desc`).all() as any[]
  return [...Map.groupBy(rows, r => r.id as string)].map(([id, list]) => ({
    id, title: list[0].title, venue: list[0].venue, city: list[0].city, nextStart: list[0].nextStart, gone: !!list[0].gone,
    reports: list.map(r => ({ kind: r.kind as string, note: r.note as string | null, at: r.at as string })),
  }))
}

export const closeReports = (eventId: string) => Number(db().prepare('delete from reports where event_id = ?').run(eventId).changes)
export const openReports = () => (db().prepare('select count(distinct event_id) as n from reports').get() as { n: number }).n
