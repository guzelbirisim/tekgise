import { createAlert } from '../../../core/query.ts'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ label?: string, query?: Record<string, unknown>, link?: string }>(event)
  if (!body?.label || !body.query || !Object.keys(body.query).length) throw createError({ statusCode: 400, statusMessage: 'Alarm için en az bir filtre gerekli' })
  return createAlert(deviceId(event), body.label, body.query, body.link ?? '/')
})
