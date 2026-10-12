import { isAdminKey } from '../../../core/profile.ts'

export default defineEventHandler(async (event) => {
  const { key } = await readBody<{ key?: string }>(event)
  if (!isAdminKey(key)) throw createError({ statusCode: 403, message: 'Anahtar yanlış' })
  setCookie(event, 'yonetici', key!, { maxAge: 60 * 60 * 24 * 365, httpOnly: true, sameSite: 'lax', path: '/' })
  return { ok: true }
})
