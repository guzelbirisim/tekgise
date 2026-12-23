// Sellers' posters are often a megabyte each. The site shows them small, so they are made small here and kept.
import { createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { db } from './db.ts'
import { POSTER_WIDTHS, RESIZED_HOSTS } from './poster-src.ts'

// Copies only: losing them costs nothing, so they stay out of data/, which is backed up.
const DIR = join(tmpdir(), 'tekgise-posters')
const MAX_BYTES = 20e6, KEEP_DAYS = 30, AT_ONCE = 3, MOST_WAITING = 200
const RETRY_MS = 60 * 60e3

const making = new Map<string, Promise<Buffer | null>>()
const failed = new Map<string, number>()
let active = 0
const waiting: (() => void)[] = []

/** Only what the site itself shows: this must not fetch any address a stranger types in. */
export function isPoster(url: string): boolean {
  try { if (!URL.canParse(url) || new URL(url).protocol !== 'https:' || !RESIZED_HOSTS.has(new URL(url).host)) return false }
  catch { return false }
  return !!db().prepare('select 1 from events where image = ?1 union all select 1 from past_events where image = ?1 limit 1').get(url)
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36', 'accept': 'image/*' }, redirect: 'error', signal: AbortSignal.timeout(10_000) })
  if (!res.ok || !res.body) throw new Error(`${res.status} ${url}`)
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += part.length
    if (size > MAX_BYTES) throw new Error(`too large: ${url}`)
    parts.push(part)
  }
  return Buffer.concat(parts)
}

async function make(url: string, width: number, file: string): Promise<Buffer | null> {
  if (waiting.length >= MOST_WAITING) return null
  if (active >= AT_ONCE) await new Promise<void>(go => waiting.push(go))
  else active++
  try {
    // The larger ones go to screens with two or three dots to a pixel, where finer flaws do not show.
    const { default: sharp } = await import('sharp')
    const small = await sharp(await download(url), { limitInputPixels: 5e7 }).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: width > 320 ? 62 : 74 }).toBuffer()
    // A copy that cannot be kept is still a picture to show.
    try {
      mkdirSync(DIR, { recursive: true, mode: 0o700 })
      await writeFile(`${file}.${process.pid}`, small)
      await rename(`${file}.${process.pid}`, file)
    }
    catch { /* full or read-only disk */ }
    return small
  }
  catch {
    if (failed.size > 5000) failed.clear()
    failed.set(url, Date.now())
    return null
  }
  finally {
    // The place passes straight to the next in line.
    const next = waiting.shift()
    if (next) next()
    else active--
  }
}

/** The poster at one of the offered widths, or null when it cannot be had: the visitor's browser then asks the seller itself. */
export async function smallPoster(url: string, width: number): Promise<Buffer | null> {
  if (!(POSTER_WIDTHS as readonly number[]).includes(width)) return null
  const file = join(DIR, `${createHash('sha1').update(`${width}|${url}`).digest('hex')}.webp`)
  const kept = await readFile(file).catch(() => null)
  if (kept) return kept
  if (Date.now() - (failed.get(url) ?? 0) < RETRY_MS) return null
  const job = making.get(file) ?? make(url, width, file).finally(() => making.delete(file))
  making.set(file, job)
  return job
}

/** Forget copies made over a month ago; one still in use is simply made again. */
export async function prunePosters() {
  const old = Date.now() - KEEP_DAYS * 86400e3
  for (const name of await readdir(DIR).catch(() => [])) {
    const file = join(DIR, name)
    const made = await stat(file).catch(() => null)
    if (made && made.mtimeMs < old) await unlink(file).catch(() => {})
  }
}
