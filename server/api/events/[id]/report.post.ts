import { addReport, networkOf } from '../../../../core/reports.ts'

// A visitor can drop the cookie and be counted afresh, so addresses are limited too. Kept in memory only, never stored.
const HOUR = 3600e3, PER_NETWORK = 20, PER_EVENT = 3, PER_PROVIDER_BLOCK = 60
let since = 0
const seen = new Map<string, number>()

export default defineEventHandler(async (event) => {
  if (Date.now() - since > HOUR) { seen.clear(); since = Date.now() }
  const id = getRouterParam(event, 'id')!, address = getRequestHeader(event, 'cf-connecting-ip') ?? ''
  const over = (key: string, most: number) => {
    const n = (seen.get(key) ?? 0) + 1
    seen.set(key, n)
    return n > most
  }
  // An id that cannot exist is refused before anything is remembered about it.
  if (!/^[0-9a-f]{10}$/.test(id)) throw createError({ statusCode: 404, message: 'Etkinlik bulunamadı' })
  // One connection, and the larger IPv6 block some connections are given (a /48); then each of them about one event.
  // In this order, stopping at the first: whoever is over the limit adds nothing more to memory.
  const network = networkOf(address), block = `block ${networkOf(address, 3)}`
  const tooMany = over(network, PER_NETWORK) || over(block, PER_PROVIDER_BLOCK) || over(`${network} ${id}`, PER_EVENT) || over(`${block} ${id}`, PER_EVENT * 2)
  const body = await readBody<{ kind?: unknown, note?: unknown } | null>(event)
  const result = tooMany ? 'limit' : addReport(deviceId(event), id, body?.kind, body?.note)
  if (result === 'limit') throw createError({ statusCode: 429, message: 'Şu an çok fazla bildirim var. Daha sonra yeniden dene.' })
  if (result === 'missing') throw createError({ statusCode: 404, message: 'Etkinlik bulunamadı' })
  if (result === 'invalid') throw createError({ statusCode: 400, message: 'Neyin yanlış olduğunu seç; "Başka bir şey" için kısaca yaz.' })
  return { ok: true }
})
