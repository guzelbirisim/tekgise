import { refresh } from '../../core/ingest.ts'

export default defineTask({
  meta: { name: 'refresh', description: 'Fetch every seller, merge, and send alerts' },
  async run() {
    return { result: await refresh(300) }
  },
})
