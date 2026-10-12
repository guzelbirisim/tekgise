import { getEvent } from '../../../core/query.ts'

export default defineEventHandler((event) => {
  const found = getEvent(getRouterParam(event, 'id')!)
  if (!found) throw createError({ statusCode: 404, statusMessage: 'Etkinlik bulunamadı' })
  return found
})
