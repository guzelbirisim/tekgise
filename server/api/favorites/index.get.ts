import { savedIds } from '../../../core/profile.ts'

export default defineEventHandler(event => savedIds(deviceId(event)))
