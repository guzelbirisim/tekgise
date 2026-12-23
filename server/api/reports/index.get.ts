import { listReports } from '../../../core/reports.ts'

export default defineEventHandler((event) => {
  requireAdmin(event)
  return listReports()
})
