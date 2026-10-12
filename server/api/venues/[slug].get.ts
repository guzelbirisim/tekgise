import { getVenue } from '../../../core/query.ts'

export default defineEventHandler((event) => {
  const found = getVenue(getRouterParam(event, 'slug')!)
  if (!found) throw createError({ statusCode: 404, statusMessage: 'Mekan bulunamadı' })
  return found
})
