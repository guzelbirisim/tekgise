import type { H3Event } from 'h3'

/** What was posted, or an empty object when that is nothing or not an object. Its fields are still whatever was sent. */
export async function bodyOf(event: H3Event): Promise<Record<string, any>> {
  const body = await readBody<unknown>(event)
  return body && typeof body === 'object' ? body as Record<string, any> : {}
}
