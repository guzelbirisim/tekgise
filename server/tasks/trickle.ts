import { trickle } from '../../core/trickle.ts'

export default defineTask({
  meta: { name: 'trickle', description: 'Fetch a few pages from sellers that limit requests' },
  async run() {
    return { result: await trickle() }
  },
})
