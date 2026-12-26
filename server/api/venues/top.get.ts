import { topVenues } from '../../../core/query.ts'

export default defineEventHandler((event) => {
  const { sehir } = getQuery(event)
  return topVenues(sehir ? String(sehir) : null)
})
