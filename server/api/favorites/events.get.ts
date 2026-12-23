import { savedIds } from '../../../core/profile.ts'
import { eventsById } from '../../../core/query.ts'

// Everything this profile saved, in one list.
export default defineEventHandler(event => eventsById(savedIds(deviceId(event))))
