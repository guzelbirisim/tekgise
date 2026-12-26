import { db, tx } from '../../core/db.ts'
import { ratePopularity } from '../../core/interest.ts'

// A new version may weigh things differently; it should not take until the next rebuild to show.
export default defineNitroPlugin(() => {
  try { tx(() => ratePopularity(db())) }
  catch (e: any) { console.error('popularity not rated at start:', e?.message) }
})
