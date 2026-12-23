import { isAdminKey } from '../../../core/profile.ts'

export default defineEventHandler(async (event) => {
  const { key } = await bodyOf(event)
  refuseOver(event, 'admin', 10)
  if (typeof key !== 'string' || !isAdminKey(key)) {
    countUse(event, 'admin')
    throw createError({ statusCode: 403, message: 'Anahtar yanlış' })
  }
  setCookie(event, 'yonetici', key, { maxAge: 60 * 60 * 24 * 365, httpOnly: true, sameSite: 'lax', path: '/' })
  return { ok: true }
})
