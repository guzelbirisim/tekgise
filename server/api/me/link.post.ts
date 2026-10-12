import { linkDevice } from '../../../core/profile.ts'

// Join this browser to the profile that owns the given code.
export default defineEventHandler(async (event) => {
  const { code } = await readBody<{ code?: string }>(event)
  const target = code ? linkDevice(deviceId(event), code) : null
  if (!target) throw createError({ statusCode: 404, message: 'Bu kodla eşleşen bir cihaz yok. Kodu diğer cihazdaki Cihazlar sayfasından kontrol et.' })
  setDevice(event, target)
  return { ok: true }
})
