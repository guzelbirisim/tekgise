import { undoCategory, undoOverride } from '../../../core/admin.ts'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const body = await readBody<{ id?: number, key?: string }>(event)
  return { ok: body.id != null ? undoOverride(body.id) : body.key ? undoCategory(body.key) : false }
})
