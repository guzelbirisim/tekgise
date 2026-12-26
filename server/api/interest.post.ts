import { noteInterest } from '../../core/interest.ts'
import { isCrawler } from '../../core/profile.ts'

/** Counts a page opened or a ticket link followed. Answers the same whether or not it counted. */
export default defineEventHandler(async (event) => {
  const agent = getRequestHeader(event, 'user-agent') ?? ''
  const body = await readBody<{ kind?: unknown, id?: unknown, what?: unknown } | undefined>(event).catch(() => undefined)
  // The owner checking the site is not the public.
  if (body && agent && !isCrawler(agent) && !isAdmin(event)) noteInterest({ address: getRequestHeader(event, 'cf-connecting-ip') ?? '', agent }, body.kind, body.id, body.what)
  setResponseStatus(event, 204)
  return null
})
