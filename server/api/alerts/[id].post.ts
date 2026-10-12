import { markAlertSeen } from '../../../core/query.ts'

// Marks an alert's new events as seen.
export default defineEventHandler(event => ({ ok: markAlertSeen(deviceId(event), Number(getRouterParam(event, 'id'))) }))
