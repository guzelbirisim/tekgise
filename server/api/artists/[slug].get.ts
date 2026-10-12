import { getArtist } from '../../../core/query.ts'

export default defineEventHandler((event) => {
  const found = getArtist(getRouterParam(event, 'slug')!)
  if (!found) throw createError({ statusCode: 404, statusMessage: 'Sanatçı bulunamadı' })
  return found
})
