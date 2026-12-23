import { undoCategory, undoOverride } from '../../../core/admin.ts'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const body = await bodyOf(event)
  return { ok: body.id != null ? await undoOverride(body.id) : body.key ? await undoCategory(body.key) : false }
})
