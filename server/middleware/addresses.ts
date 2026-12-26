import { movedPath } from '../../core/addresses.ts'
import { newHome } from '../../core/site.ts'

// Old and short addresses lead to the one in use, so shared links and search results keep working.
export default defineEventHandler((event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') return
  const url = getRequestURL(event)
  const home = newHome(getRequestHost(event), event.path)
  if (home) return sendRedirect(event, home, 301)
  const to = movedPath(url.pathname)
  if (to) return sendRedirect(event, to + url.search, 301)
})
