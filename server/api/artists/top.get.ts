import { topArtists } from '../../../core/query.ts'

export default defineEventHandler((event) => {
  const { kategori } = getQuery(event)
  return topArtists(kategori ? String(kategori) : null)
})
