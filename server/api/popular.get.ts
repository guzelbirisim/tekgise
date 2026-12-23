import { popular } from '../../core/query.ts'

export default defineEventHandler((event) => {
  const { sehir, kategori } = getQuery(event)
  return popular(sehir ? String(sehir) : null, kategori ? String(kategori) : null)
})
