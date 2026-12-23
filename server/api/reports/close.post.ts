import { closeReports } from '../../../core/reports.ts'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const body = await readBody<{ id?: string }>(event)
  return { closed: body?.id ? closeReports(String(body.id)) : 0 }
})
