// How event addresses are written and read; shared by the server and the pages.
import { slugify } from './text.ts'

export const eventIdOf = (name: string) => /[0-9a-f]{10}$/.exec(name)?.[0] ?? name

/** "/etkinlik/mabel-matiz-istanbul-291ea7cf03": the words are for people, the last ten characters find the event. */
export function eventPath(e: { id: string, title: string, city?: string | null }): string {
  const title = slugify(e.title), city = slugify(e.city ?? '')
  const words = [title, `-${title}-`.includes(`-${city}-`) ? '' : city].filter(Boolean).join('-')
  const short = words.length > 80 ? words.slice(0, 80).replace(/-[^-]*$/, '') : words
  return `/etkinlik/${[short, e.id].filter(Boolean).join('-')}`
}
