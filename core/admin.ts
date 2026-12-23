// Hand corrections: split a wrong merge, merge two events the matcher missed, fix a category.
// Each change is stored and then the events are rebuilt, so it survives every later refresh.
import { groupKey, titleKey } from './build.ts'
import { CATEGORY_BY_ID } from './categories.ts'
import { db } from './db.ts'
import { rebuild } from './rebuild.ts'
import { titleTokens } from './text.ts'

interface Group { key: string, source: string }

function groupsOf(eventId: string): Group[] {
  const rows = db().prepare('select distinct source, event_key, city, venue from listings where event_id = ?').all(eventId) as any[]
  return rows.map(r => ({ key: groupKey(r), source: r.source as string }))
}

/** After a rebuild, the id of the event that now holds this group. */
function eventOf(key: string): string | null {
  const [source, eventKey] = key.split('|')
  // A seller can use one event key for a whole tour, so match the full group (city and venue included).
  const rows = db().prepare('select distinct source, event_key, city, venue, event_id from listings where source = ? and event_key = ? and event_id is not null').all(source!, eventKey!) as any[]
  return rows.find(r => groupKey(r) === key)?.event_id ?? null
}

const now = () => new Date().toISOString()

/** Take one seller's listing out of an event it was wrongly merged into. */
export async function splitSeller(eventId: string, source: string) {
  const groups = groupsOf(eventId)
  const out = groups.filter(g => g.source === source), stay = groups.filter(g => g.source !== source)
  if (!out.length || !stay.length) return null
  const d = db()
  for (const a of out) {
    for (const b of stay) {
      d.prepare(`delete from overrides where kind = 'merge' and ((a = ? and b = ?) or (a = ? and b = ?))`).run(a.key, b.key, b.key, a.key)
      d.prepare('insert or ignore into overrides (kind, a, b, note, created_at) values (?, ?, ?, ?, ?)').run('split', a.key, b.key, source, now())
    }
  }
  await rebuild({ record: false })
  return { id: eventOf(stay[0]!.key), other: eventOf(out[0]!.key) }
}

/** Join two events the matcher kept apart. */
export async function mergeEvents(eventId: string, otherId: string) {
  const a = groupsOf(eventId), b = groupsOf(otherId)
  if (!a.length || !b.length || eventId === otherId) return null
  const d = db()
  for (const x of a) for (const y of b) d.prepare(`delete from overrides where kind = 'split' and ((a = ? and b = ?) or (a = ? and b = ?))`).run(x.key, y.key, y.key, x.key)
  d.prepare('insert or ignore into overrides (kind, a, b, created_at) values (?, ?, ?, ?)').run('merge', a[0]!.key, b[0]!.key, now())
  await rebuild({ record: false })
  return { id: eventOf(a[0]!.key) }
}

/** Events on the same day in the same city: the only plausible merge partners. Most similar titles first. */
export function mergeCandidates(eventId: string) {
  const d = db()
  const self = d.prepare('select title, city from events where id = ?').get(eventId) as { title: string, city: string | null } | undefined
  if (!self) return []
  const rows = d.prepare(`select distinct e.id, e.title, e.venue, e.sellers, e.first_start as nextStart, e.price_min as priceMin
    from listings mine join listings theirs on substr(theirs.starts_at, 1, 10) = substr(mine.starts_at, 1, 10) and theirs.event_id != mine.event_id
    join events e on e.id = theirs.event_id
    where mine.event_id = ? and e.city is ?`).all(eventId, self.city) as any[]
  const mine = titleTokens(self.title)
  const score = (title: string) => titleTokens(title).filter(t => mine.includes(t)).length
  return rows.map(r => ({ ...r, score: score(r.title) })).sort((x, y) => y.score - x.score || x.title.localeCompare(y.title, 'tr')).slice(0, 8)
}

export function setCategory(eventId: string, cat: string, sub: string | null) {
  const d = db()
  const event = d.prepare('select title from events where id = ?').get(eventId) as { title: string } | undefined
  const category = CATEGORY_BY_ID.get(cat)
  if (!event || !category) return false
  const cleanSub = sub && category.subs[sub] ? sub : null
  d.prepare('insert or replace into cat_overrides (title_key, cat, sub, title, created_at) values (?, ?, ?, ?, ?)').run(titleKey(event.title), cat, cleanSub, event.title, now())
  // Shown at once; the next build applies it to every event with the same title.
  d.prepare('update events set cat = ?, sub = ? where id = ?').run(cat, cleanSub, eventId)
  return true
}

export function listCorrections() {
  const d = db()
  const label = (key: string) => {
    const [source, eventKey, city] = key.split('|')
    const rows = d.prepare('select distinct source, event_key, city, venue, title from listings where source = ? and event_key = ?').all(source!, eventKey!) as any[]
    const row = rows.find(r => groupKey(r) === key) ?? rows[0]
    return { source, title: row?.title ?? eventKey, venue: row?.venue ?? '', city }
  }
  const overrides = (d.prepare('select id, kind, a, b, created_at as createdAt from overrides order by id desc').all() as any[]).map(o => ({ id: o.id, kind: o.kind, createdAt: o.createdAt, a: label(o.a), b: label(o.b) }))
  const categories = d.prepare('select title_key as key, title, cat, sub, created_at as createdAt from cat_overrides order by created_at desc').all()
  return { overrides, categories }
}

export async function undoOverride(id: number) {
  const done = db().prepare('delete from overrides where id = ?').run(id).changes > 0
  if (done) await rebuild({ record: false })
  return done
}

export async function undoCategory(key: string) {
  const done = db().prepare('delete from cat_overrides where title_key = ?').run(key).changes > 0
  if (done) await rebuild({ record: false })
  return done
}
