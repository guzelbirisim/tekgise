import { mergeCandidates } from '../../../../core/admin.ts'

export default defineEventHandler((event) => {
  requireAdmin(event)
  return mergeCandidates(getRouterParam(event, 'id')!)
})
