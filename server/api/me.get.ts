import { findProfile } from '../../core/profile.ts'

// Who this browser is: its link code, the code of its calendar, and whether it may make corrections.
export default defineEventHandler((event) => {
  // Null for a crawler, which has no profile.
  const profile = findProfile(deviceId(event))
  return { code: profile?.code ?? '', feed: profile?.feed ?? '', admin: isAdmin(event) }
})
