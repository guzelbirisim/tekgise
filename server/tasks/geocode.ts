import { geocode } from '../../core/geocode.ts'

export default defineTask({
  meta: { name: 'geocode', description: 'Look up halls without coordinates in OpenStreetMap' },
  async run() {
    return { result: await geocode() }
  },
})
