import type { H3Event } from 'h3'
import { noteInterest } from '../../core/interest.ts'
import { isCrawler } from '../../core/profile.ts'

/** Counts what a visitor did towards popularity. Crawlers and the owner checking the site are not the public. */
export function countInterest(event: H3Event, kind: unknown, id: unknown, what: unknown) {
  const agent = getRequestHeader(event, 'user-agent') ?? ''
  if (agent && !isCrawler(agent) && !isAdmin(event)) noteInterest({ address: getRequestHeader(event, 'cf-connecting-ip') ?? '', agent }, kind, id, what)
}
