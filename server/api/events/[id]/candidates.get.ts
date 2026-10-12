import { mergeCandidates } from '../../../../core/admin.ts'

export default defineEventHandler(event => mergeCandidates(getRouterParam(event, 'id')!))
