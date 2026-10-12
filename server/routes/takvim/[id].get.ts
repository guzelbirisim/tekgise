import { eventIcs } from '../../../core/extras.ts'

export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id')!.replace(/\.ics$/, '')
  const ics = eventIcs(id, getQuery(event).t ? String(getQuery(event).t) : undefined, siteBase(event))
  if (!ics) throw createError({ statusCode: 404, message: 'Etkinlik bulunamadı' })
  setHeader(event, 'content-type', 'text/calendar; charset=utf-8')
  setHeader(event, 'content-disposition', `attachment; filename="tekgise-${id}.ics"`)
  return ics
})
