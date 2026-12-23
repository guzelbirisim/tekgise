import { linkDevice } from '../../../core/profile.ts'

// Join this browser to the profile that owns the given code.
export default defineEventHandler(async (event) => {
  const { code } = await bodyOf(event)
  refuseOver(event, 'link', 20)
  const target = typeof code === 'string' ? linkDevice(deviceId(event), code) : null
  if (!target) {
    countUse(event, 'link')
    throw createError({ statusCode: 404, message: 'Bu kodla eşleşen bir cihaz yok. Kodu diğer cihazdaki Cihazlar sayfasından kontrol et.' })
  }
  setDevice(event, target)
  return { ok: true }
})
