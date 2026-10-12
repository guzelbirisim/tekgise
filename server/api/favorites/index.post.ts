import { savedIds, saveEvent, unsaveEvent } from '../../../core/profile.ts'

// { id, on } saves or removes one event; { ids } imports a list kept by an older version in the browser.
export default defineEventHandler(async (event) => {
  const profile = deviceId(event)
  const body = await readBody<{ id?: string, on?: boolean, ids?: string[] }>(event)
  for (const id of body.ids ?? []) saveEvent(profile, id)
  if (body.id) body.on === false ? unsaveEvent(profile, body.id) : saveEvent(profile, body.id)
  return savedIds(profile)
})
