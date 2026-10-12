import { changesFor } from '../../../core/extras.ts'
import { savedIds } from '../../../core/profile.ts'

// Price drops, sell-outs and new sellers on the events this profile saved.
export default defineEventHandler(event => changesFor(savedIds(deviceId(event))))
