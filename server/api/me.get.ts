import { ensureProfile } from '../../core/profile.ts'

// Who this browser is: its link code, and whether it may make corrections.
export default defineEventHandler((event) => {
  const profile = ensureProfile(deviceId(event))
  return { code: profile.code, admin: isAdmin(event) }
})
