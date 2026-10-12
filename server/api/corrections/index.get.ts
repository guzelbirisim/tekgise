import { listCorrections } from '../../../core/admin.ts'

export default defineEventHandler((event) => {
  requireAdmin(event)
  return listCorrections()
})
