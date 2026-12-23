import { refresh } from '../../core/ingest.ts'
import { prunePosters } from '../../core/posters.ts'
import { pruneProfiles } from '../../core/profile.ts'

export default defineTask({
  meta: { name: 'refresh', description: 'Fetch every seller, merge, and send alerts' },
  async run() {
    await prunePosters()
    pruneProfiles()
    return { result: await refresh() }
  },
})
