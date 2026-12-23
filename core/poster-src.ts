// Where the browser gets a poster in a given width; shared by the server and the pages.

export const POSTER_WIDTHS = [320, 480, 640] as const

/** Sellers whose posters come in one size only: the site makes the small ones itself (posters.ts). */
export const RESIZED_HOSTS = new Set(['www.biletix.com', 'b6s54eznn8xq.merlincdn.net', 'cdn.mobilet.com', 'www.biletimgo.com', 'cdn.bugece.co', 'issanat.com.tr'])

/** The same picture about `width` pixels wide. Bubilet and Passo make any size themselves, and answer browsers but not servers. */
export function posterSrc(src: string, width: typeof POSTER_WIDTHS[number]): string {
  if (!URL.canParse(src)) return src
  const url = new URL(src)
  if (url.host === 'cdn.bubilet.com.tr') return src.replace(/\/width=\d+/, `/width=${width}`).replace(/quality=100(?=%2C|,|\/)/, 'quality=80')
  if (url.host === 'image.passo.com.tr') {
    const w = Number(url.searchParams.get('w')), h = Number(url.searchParams.get('h'))
    if (!w || !h || w <= width) return src
    return src.replace(`w=${w}`, `w=${width}`).replace(`h=${h}`, `h=${Math.round(h * width / w)}`)
  }
  return url.protocol === 'https:' && RESIZED_HOSTS.has(url.host) ? `/poster/${width}.webp?u=${encodeURIComponent(src)}` : src
}
