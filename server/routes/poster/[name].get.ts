import { POSTER_WIDTHS } from '../../../core/poster-src.ts'
import { isPoster, smallPoster } from '../../../core/posters.ts'

// The name ends in .webp so that the cache in front of the site keeps it.
export default defineEventHandler(async (event) => {
  const width = Number(/^(\d+)\.webp$/.exec(getRouterParam(event, 'name') ?? '')?.[1])
  const { u } = getQuery(event)
  if (!POSTER_WIDTHS.some(w => w === width) || typeof u !== 'string' || !isPoster(u)) throw createError({ statusCode: 404, message: 'Afiş bulunamadı' })
  const image = await smallPoster(u, width)
  if (!image) {
    setHeader(event, 'cache-control', 'public, max-age=3600')
    return sendRedirect(event, u, 302)
  }
  setHeader(event, 'content-type', 'image/webp')
  setHeader(event, 'cache-control', 'public, max-age=2592000, immutable')
  return image
})
