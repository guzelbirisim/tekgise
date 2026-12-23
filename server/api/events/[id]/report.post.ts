import { addReport, networkOf } from '../../../../core/reports.ts'

// A visitor can drop the cookie and be counted afresh, so addresses are limited too. Kept in memory only, never stored.
const HOUR = 3600e3, PER_HOUR = 20
let since = 0
const seen = new Map<string, number>()

export default defineEventHandler(async (event) => {
  if (Date.now() - since > HOUR) { seen.clear(); since = Date.now() }
  const address = networkOf(getRequestHeader(event, 'cf-connecting-ip') ?? '')
  const n = (seen.get(address) ?? 0) + 1
  seen.set(address, n)
  const body = await readBody<{ kind?: unknown, note?: unknown } | null>(event)
  const result = n > PER_HOUR ? 'limit' : addReport(deviceId(event), getRouterParam(event, 'id')!, body?.kind, body?.note)
  if (result === 'limit') throw createError({ statusCode: 429, message: 'Şu an çok fazla bildirim var. Daha sonra yeniden dene.' })
  if (result === 'missing') throw createError({ statusCode: 404, message: 'Etkinlik bulunamadı' })
  if (result === 'invalid') throw createError({ statusCode: 400, message: 'Neyin yanlış olduğunu seç; "Başka bir şey" için kısaca yaz.' })
  return { ok: true }
})
