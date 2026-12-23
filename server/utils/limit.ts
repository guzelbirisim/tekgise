import type { H3Event } from 'h3'
import { networkOf } from '../../core/reports.ts'

// How often one connection did something in this hour. Kept in memory only, never stored.
const HOUR = 3600e3
let since = 0
const seen = new Map<string, number>()

const keyOf = (event: H3Event, what: string) => `${what} ${networkOf(getRequestHeader(event, 'cf-connecting-ip') ?? '', 3)}`

export function countUse(event: H3Event, what: string) {
  const key = keyOf(event, what)
  seen.set(key, (seen.get(key) ?? 0) + 1)
}

/** Refuse a connection that already did `what` `most` times in this hour. */
export function refuseOver(event: H3Event, what: string, most: number) {
  if (Date.now() - since > HOUR) { seen.clear(); since = Date.now() }
  if ((seen.get(keyOf(event, what)) ?? 0) >= most) throw createError({ statusCode: 429, message: 'Çok fazla deneme oldu. Bir saat sonra yeniden dene.' })
}
