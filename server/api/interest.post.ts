/** Counts a page opened or a ticket link followed. Answers the same whether or not it counted. Saves are counted where they are made. */
export default defineEventHandler(async (event) => {
  const body = await readBody<{ kind?: unknown, id?: unknown, what?: unknown } | undefined>(event).catch(() => undefined)
  if (body?.what === 'open' || body?.what === 'ticket') countInterest(event, body.kind, body.id, body.what)
  setResponseStatus(event, 204)
  return null
})
