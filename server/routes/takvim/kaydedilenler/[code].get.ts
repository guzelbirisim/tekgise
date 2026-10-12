import { savedIcs } from '../../../../core/extras.ts'
import { db } from '../../../../core/db.ts'

// A feed of a profile's saved events, addressed by its link code so a calendar app can subscribe without cookies.
export default defineEventHandler((event) => {
  const code = getRouterParam(event, 'code')!.replace(/\.ics$/, '').toUpperCase()
  const profile = db().prepare('select id from profiles where code = ?').get(code) as { id: string } | undefined
  if (!profile) throw createError({ statusCode: 404, message: 'Takvim bulunamadı' })
  setHeader(event, 'content-type', 'text/calendar; charset=utf-8')
  return savedIcs(profile.id, siteBase(event))
})
