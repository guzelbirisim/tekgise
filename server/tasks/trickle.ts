import { trickle } from '../../core/trickle.ts'

export default defineTask({
  meta: { name: 'trickle', description: 'Read what is due from sellers that limit requests' },
  async run() {
    return { result: await trickle() }
  },
})
