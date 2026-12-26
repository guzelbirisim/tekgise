import { savedIds, saveEvent, unsaveEvent } from '../../../core/profile.ts'

// { id, on } saves or removes one event; { ids } imports a list kept by an older version in the browser.
export default defineEventHandler(async (event) => {
  const profile = deviceId(event)
  const { id, on, ids } = await bodyOf(event)
  if (Array.isArray(ids)) for (const one of ids.slice(0, 500)) if (typeof one === 'string') saveEvent(profile, one)
  if (typeof id === 'string' && on !== false) countInterest(event, 'event', id, 'save')
  if (typeof id === 'string') on === false ? unsaveEvent(profile, id) : saveEvent(profile, id)
  return savedIds(profile)
})
