// Page addresses that never change. Events and venues are rebuilt from scratch on every run, so what identifies them is
// kept here: which address each seller's entry belongs to, and where an address that is no longer used leads now.
import { db } from './db.ts'
import { eventIdOf, eventPath } from './paths.ts'

type Kind = 'event' | 'venue'

export interface Group {
  /** What the sellers call the parts of this event or venue. */
  keys: string[]
  /** The addresses its listings or events were under at the last build. */
  held: string[]
  /** Addresses this group may have had before they were kept. */
  former: string[]
  /** The nth address to try for a group never seen before. */
  fresh: (n: number) => string
}

const KEEP_DAYS = 400

/**
 * One address per group. A group keeps the address its parts had at the last build; when two are merged the older address
 * wins and the other leads to it; when one is split the larger part keeps it. `save` stores the outcome, inside the caller's transaction.
 */
export function settle(kind: Kind, groups: Group[], now = new Date().toISOString()) {
  const d = db()
  const known = new Map((d.prepare('select key, id, since, at from address_keys where kind = ?').all(kind) as { key: string, id: string, since: string, at: string }[]).map(r => [r.key, r]))
  const sinceOf = new Map([...known.values()].map(r => [r.id, r.since]))

  const claims = groups.flatMap((g, group) => {
    const rows = g.keys.map(k => known.get(k)).filter(r => !!r)
    // Renamed by its seller: known by what it holds, unless whatever still has the name wants the address.
    const held = new Set(g.held)
    if (!rows.length && held.size === 1) return [...held].map(id => ({ group, id, since: sinceOf.get(id) ?? now, votes: 0 }))
    return [...Map.groupBy(rows, r => r.id)].map(([id, votes]) => ({ group, id, since: votes[0]!.since, votes: votes.length }))
  }).sort((a, b) => a.since.localeCompare(b.since) || b.votes - a.votes || a.id.localeCompare(b.id) || groups[a.group]!.keys[0]!.localeCompare(groups[b.group]!.keys[0]!))

  const ids: string[] = Array(groups.length)
  const since: string[] = Array(groups.length).fill(now)
  const used = new Set<string>()
  for (const c of claims) {
    if (ids[c.group] || used.has(c.id)) continue
    ids[c.group] = c.id
    since[c.group] = c.since
    used.add(c.id)
  }
  const reserved = new Set([...known.values()].map(r => r.id))
  groups.forEach((g, i) => {
    for (let n = 0; !ids[i]; n++) {
      const id = g.fresh(n)
      if (!used.has(id) && !reserved.has(id)) { ids[i] = id; used.add(id) }
    }
  })
  /** Addresses given up in a merge, and the one that took their place. */
  const moved = new Map(claims.filter(c => !used.has(c.id)).map(c => [c.id, ids[c.group]!]))
  // The same for an address whose contents all went to one other group.
  const holders = Map.groupBy(groups.flatMap((g, i) => [...new Set(g.held)].map(id => ({ id, i }))), h => h.id)
  for (const [id, where] of holders) if (where.length === 1 && !used.has(id) && !moved.has(id)) moved.set(id, ids[where[0]!.i]!)

  const save = () => {
    const put = d.prepare('insert into address_keys (kind, key, id, since, at) values (?, ?, ?, ?, ?) on conflict do update set id = excluded.id, since = excluded.since, at = excluded.at')
    // When a key was last seen matters only to within a few days, so an unchanged one is not written on every build.
    const lately = new Date(Date.parse(now) - 7 * 86400e3).toISOString()
    groups.forEach((g, i) => {
      for (const k of g.keys) {
        const was = known.get(k)
        if (!was || was.id !== ids[i] || was.since !== since[i] || was.at < lately) put.run(kind, k, ids[i]!, since[i]!, now)
      }
    })
    const lead = d.prepare('insert or replace into address_moves (kind, old, id) values (?, ?, ?)')
    for (const [old, id] of moved) {
      d.prepare('update address_moves set id = ? where kind = ? and id = ?').run(id, kind, old)
      d.prepare('update address_keys set id = ? where kind = ? and id = ?').run(id, kind, old)
      lead.run(kind, old, id)
    }
    const leads = new Map((d.prepare('select old, id from address_moves where kind = ?').all(kind) as { old: string, id: string }[]).map(r => [r.old, r.id]))
    groups.forEach((g, i) => {
      for (const old of g.former) {
        if (used.has(old) || reserved.has(old) || used.has(leads.get(old) ?? '')) continue
        lead.run(kind, old, ids[i]!)
        leads.set(old, ids[i]!)
      }
    })
    // An address in use again leads nowhere else.
    for (const old of leads.keys()) if (used.has(old)) d.prepare('delete from address_moves where kind = ? and old = ?').run(kind, old)
    d.prepare('delete from address_keys where at < ?').run(new Date(Date.now() - KEEP_DAYS * 86400e3).toISOString())
  }
  return { ids, moved, save }
}

/** The address in use now for one that may be old. */
export const current = (kind: Kind, id: string): string =>
  (db().prepare('select id from address_moves where kind = ? and old = ?').get(kind, id) as { id: string } | undefined)?.id ?? id

/** The one address of an event, venue or artist page when `path` is an older or shorter way to write it, or null. */
export function movedPath(path: string): string | null {
  const [, kind, name] = /^\/(e|etkinlik|mekan|sanatci)\/([^/]+)$/.exec(path) ?? []
  if (!kind || !name) return null
  let to: string
  if (kind === 'sanatci') {
    // "ayna-turkiye-turnesi" was a page of its own before build.ts took such endings off.
    const act = name.replace(/-(((turkiye|avrupa|dunya|veda)-)?turne(si|de)?|etkinlik)$/, '')
    const known = db().prepare('select 1 from artists where slug = ?')
    return act !== name && !known.get(name) && known.get(act) ? `/sanatci/${act}` : null
  }
  if (kind === 'mekan') to = `/mekan/${current('venue', name)}`
  else {
    const event = db().prepare('select id, title, city from events where id = ?').get(current('event', eventIdOf(name))) as { id: string, title: string, city: string | null } | undefined
    if (!event) return null
    to = eventPath(event)
  }
  return to === path ? null : to
}
