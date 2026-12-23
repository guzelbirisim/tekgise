import { movedPath } from '../../core/addresses.ts'

// Old and short addresses lead to the one in use, so shared links and search results keep working.
export default defineEventHandler((event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') return
  const url = getRequestURL(event)
  const to = movedPath(url.pathname)
  if (to) return sendRedirect(event, to + url.search, 301)
})
