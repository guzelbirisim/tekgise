import { pushTo, subscribe, unsubscribe } from '../../../core/push.ts'

// { subscription } turns notifications on for this browser, { endpoint, off: true } turns them off,
// { test: true } sends a sample to every browser this profile has subscribed.
export default defineEventHandler(async (event) => {
  const profile = deviceId(event)
  const body = await readBody<{ subscription?: any, endpoint?: string, off?: boolean, test?: boolean }>(event)
  if (body.off && body.endpoint) return { ok: unsubscribe(profile, body.endpoint) }
  if (body.subscription && !subscribe(profile, body.subscription)) throw createError({ statusCode: 400, message: 'Bildirim aboneliği geçersiz' })
  if (body.test) return { delivered: await pushTo(profile, { title: 'tekgişe bildirimleri açık', body: 'Alarmlarına yeni etkinlik eklenince ya da kaydettiklerinin fiyatı düşünce böyle haber vereceğiz.', url: '/alarmlar', tag: 'test' }) }
  return { ok: true }
})
