import { createAlert } from '../../../core/query.ts'

export default defineEventHandler(async (event) => {
  const { label, query, link } = await bodyOf(event)
  refuseOver(event, 'alert', 100)
  const made = typeof label === 'string' && label && query && typeof query === 'object' ? createAlert(deviceId(event), label, query, typeof link === 'string' ? link : '/') : 'invalid'
  if (made === 'invalid') throw createError({ statusCode: 400, message: 'Alarm için en az bir filtre gerekli' })
  if (made === 'full') throw createError({ statusCode: 409, message: 'En fazla 50 alarm kurabilirsin. Yenisi için birini sil.' })
  countUse(event, 'alert')
  countInterest(event, 'artist', query.sanatci, 'save')
  countInterest(event, 'venue', query.mekan, 'save')
  return made
})
