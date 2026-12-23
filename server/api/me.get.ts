import { findProfile } from '../../core/profile.ts'

// Who this browser is: its link code, and whether it may make corrections.
export default defineEventHandler((event) => {
  // Null for a crawler, which has no profile.
  const profile = findProfile(deviceId(event))
  return { code: profile?.code ?? '', admin: isAdmin(event) }
})
