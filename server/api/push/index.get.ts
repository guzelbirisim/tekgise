import { pushPublicKey, subscriptionCount } from '../../../core/push.ts'

// What a browser needs to subscribe, and whether this profile already has any browser subscribed.
export default defineEventHandler(event => ({ key: pushPublicKey(), devices: subscriptionCount(deviceId(event)) }))
