import { savedIcs } from '../../../../core/extras.ts'
import { db } from '../../../../core/db.ts'

// A feed of a profile's saved events, addressed by a code of its own so a calendar app can subscribe without cookies.
// That code opens nothing else: whoever is given the calendar cannot join or change the profile.
export default defineEventHandler((event) => {
  const code = getRouterParam(event, 'code')!.replace(/\.ics$/, '')
  const profile = db().prepare('select id from profiles where feed = ?').get(code) as { id: string } | undefined
  if (!profile) throw createError({ statusCode: 404, message: 'Takvim bulunamadı' })
  setHeader(event, 'content-type', 'text/calendar; charset=utf-8')
  return savedIcs(profile.id, siteBase(event))
})
