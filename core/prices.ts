// What a ticket for one date has cost over time. Kept per seller and date: the lowest price of a whole event also moves
// when a cheap date passes, which is no price change at all.
import { db, LIST_PRICE_SOURCES } from './db.ts'

export interface PricePoint { source: string, price: number | null, at: string }
export interface PriceStep { at: string, price: number | null, source: string | null }

/** Notes every price that differs from the last one noted. A sold-out ticket has none. Called after each build. */
export function logPrices(at: string): number {
  const d = db()
  d.prepare('delete from price_log where substr(starts_at, 1, 10) < ?').run(at.slice(0, 10))
  // A seller's one price for all dates, and a price list that ignores what is sold out, say nothing about this date.
  const skip = [...LIST_PRICE_SOURCES].map(s => `'${s}'`).join(',')
  return Number(d.prepare(`with now as (
      select source, event_key, starts_at, min(case when sold_out then null else price_min end) as price from listings
      where series_price = 0 and source not in (${skip}) group by source, event_key, starts_at
    ), was as (
      select source, event_key, starts_at, price, row_number() over (partition by source, event_key, starts_at order by at desc) as n from price_log
    )
    insert or replace into price_log (source, event_key, starts_at, price, at)
    select now.source, now.event_key, now.starts_at, now.price, ? from now
    left join was on was.n = 1 and was.source = now.source and was.event_key = now.event_key and was.starts_at = now.starts_at
    where case when was.n is null then now.price is not null
      when was.price is null or now.price is null then was.price is not now.price
      else abs(was.price - now.price) >= 1 end`).run(at).changes)
}

/** The cheapest ticket on sale at any seller, as steps in time; price null while none was. */
export function cheapestOverTime(points: PricePoint[]): PriceStep[] {
  const steps: PriceStep[] = []
  const current = new Map<string, number | null>()
  for (const [at, changed] of Map.groupBy([...points].sort((a, b) => a.at.localeCompare(b.at)), p => p.at)) {
    for (const p of changed) current.set(p.source, p.price)
    let best: PriceStep = { at, price: null, source: null }
    for (const [source, price] of current) if (price != null && (best.price == null || price < best.price)) best = { at, price, source }
    if (steps.at(-1)?.price !== best.price) steps.push(best)
  }
  return steps
}

/** For each date of an event whose price has moved, how it moved. */
export function priceHistory(eventId: string): { session: string, steps: PriceStep[] }[] {
  const rows = db().prepare(`select distinct coalesce(l.session, l.starts_at) as session, l.source || '|' || l.event_key || '|' || l.starts_at as source, p.price, p.at
    from listings l join price_log p on p.source = l.source and p.event_key = l.event_key and p.starts_at = l.starts_at
    where l.event_id = ? and l.suspect = 0 order by session`).all(eventId) as unknown as (PricePoint & { session: string })[]
  return [...Map.groupBy(rows, r => r.session)]
    .map(([session, points]) => ({ session, steps: cheapestOverTime(points).map(s => ({ ...s, source: s.source?.split('|')[0] ?? null })) }))
    .filter(h => new Set(h.steps.map(s => s.price).filter(p => p != null)).size > 1)
}
