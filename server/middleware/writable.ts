import { writable } from '../../core/rebuild.ts'

// Whatever may store something for a visitor waits here while a rebuild is being stored. Everything else goes on.
export default defineEventHandler(async (event) => {
  if ((event.method !== 'GET' && event.method !== 'HEAD') || /^\/api\/(me|favorites|alerts|push)\b/.test(event.path)) await writable()
})
