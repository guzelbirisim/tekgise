import { listAlerts } from '../../../core/query.ts'

export default defineEventHandler(event => listAlerts(deviceId(event)))
