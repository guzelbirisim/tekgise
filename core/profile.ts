// Profiles, saved events and the admin key. There are no accounts: a browser's cookie points at a profile,
// and a profile's short code lets a second device point at the same one.
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { groupKey } from './build.ts'
import { current } from './addresses.ts'
import { db, newCode, newFeed, tx } from './db.ts'

const MOST_SAVED = 500
const now = () => new Date().toISOString()

export const newProfileId = () => randomUUID()

export function ensureProfile(id: string) {
  const d = db()
  if (!d.prepare('select 1 from profiles where id = ?').get(id)) d.prepare('insert into profiles (id, code, feed, created_at) values (?, ?, ?, ?)').run(id, newCode(), newFeed(), now())
}

/** Every browser that ever looked in has a profile. Those that kept nothing go after a month; one that returns gets a new one under the same cookie. */
export const pruneProfiles = () => Number(db().prepare(`delete from profiles where created_at < ? and id not in (select profile from favorites where profile is not null)
  and id not in (select device from alerts) and id not in (select profile from push_subs)`).run(new Date(Date.now() - 30 * 86400e3).toISOString()).changes)

/**
 * Point this device at the profile that owns `code`. What the device had saved moves across, so nothing is lost.
 * Returns the profile id the cookie should now hold, or null when the code is unknown.
 */
export function linkDevice(currentId: string, code: string): string | null {
  const d = db()
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const target = d.prepare('select id from profiles where code = ?').get(clean) as { id: string } | undefined
  if (!target) return null
  if (target.id === currentId) return target.id
  tx(() => {
    d.prepare('update or ignore favorites set profile = ? where profile = ?').run(target.id, currentId)
    d.prepare('delete from favorites where profile = ?').run(currentId)
    for (const a of d.prepare('select id, query from alerts where device = ?').all(currentId) as { id: number, query: string }[]) {
      const dup = d.prepare('select 1 from alerts where device = ? and query = ?').get(target.id, a.query)
      if (dup) d.prepare('delete from alerts where id = ?').run(a.id)
      else d.prepare('update alerts set device = ? where id = ?').run(target.id, a.id)
    }
    d.prepare('update push_subs set profile = ? where profile = ?').run(target.id, currentId)
    d.prepare('delete from profiles where id = ?').run(currentId)
  })
  return target.id
}

// --- Saved events --------------------------------------------------------------------------------

/** The listing group an event id is built from; saved events are stored by it so they survive re-merges. */
function anchorOf(eventId: string): string | null {
  const rows = db().prepare('select distinct source, event_key, city, venue from listings where event_id = ?').all(eventId) as any[]
  return rows.map(r => groupKey(r)).sort()[0] ?? null
}

export const savedIds = (profile: string) =>
  (db().prepare('select f.event_id as id from favorites f join events e on e.id = f.event_id where f.profile = ? order by f.added_at desc').all(profile) as { id: string }[]).map(r => r.id)

export function saveEvent(profile: string, address: string): boolean {
  const eventId = current('event', address)
  const key = anchorOf(eventId)
  const title = (db().prepare('select title from events where id = ?').get(eventId) as any)?.title
  if (!key || !title || (db().prepare('select count(*) as n from favorites where profile = ?').get(profile) as { n: number }).n >= MOST_SAVED) return false
  db().prepare('insert or replace into favorites (profile, gkey, event_id, title, added_at) values (?, ?, ?, ?, ?)').run(profile, key, eventId, title, now())
  return true
}

export const unsaveEvent = (profile: string, eventId: string) => db().prepare('delete from favorites where profile = ? and event_id = ?').run(profile, current('event', eventId)).changes > 0

// --- Admin ---------------------------------------------------------------------------------------

/** The key that unlocks corrections. Generated once and kept in the database; `pnpm ingest key` prints it. */
export function adminKey(): string {
  const d = db()
  const found = (d.prepare(`select value from meta where key = 'admin_key'`).get() as any)?.value as string | undefined
  if (found) return found
  const key = randomBytes(18).toString('base64url')
  d.prepare(`insert into meta (key, value) values ('admin_key', ?)`).run(key)
  return key
}

export function isAdminKey(given: string | undefined | null): boolean {
  if (!given) return false
  const a = Buffer.from(given), b = Buffer.from(adminKey())
  return a.length === b.length && timingSafeEqual(a, b)
}

export const findProfile = (id: string) => (db().prepare('select id, code, feed from profiles where id = ?').get(id) as { id: string, code: string, feed: string } | undefined) ?? null

/** Known crawlers by name. Never by "bot" alone: CUBOT is a phone. */
export const isCrawler = (agent: string | undefined) =>
  /\b(googlebot|google-inspectiontool|storebot-google|bingbot|yandex(bot|images|renderresourcesbot)|baiduspider|duckduckbot|applebot|slurp|petalbot|semrushbot|ahrefsbot|mj12bot|dotbot|gptbot|claudebot|ccbot|perplexitybot|amazonbot|bytespider|twitterbot|facebookexternalhit|linkedinbot|telegrambot|discordbot|whatsapp|chrome-lighthouse)\b/i.test(agent ?? '')
