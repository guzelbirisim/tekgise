// Polite HTTP for the connectors: a browser-like user agent, a timeout, and a fixed gap between requests to the same host.

import { SITE } from './site.ts'
import { fetch as relayFetch, ProxyAgent } from 'undici'

// Some sellers refuse data-centre addresses. When TEKGISE_RELAY points at an HTTP proxy whose exit they accept
// (on the server: the warp-proxy service), requests to those sellers go through it; everything else goes out directly.
const RELAY = process.env.TEKGISE_RELAY ? new ProxyAgent(process.env.TEKGISE_RELAY) : undefined
const RELAY_HOSTS = (process.env.TEKGISE_RELAY_HOSTS ?? 'passo.com.tr,bubilet.com.tr,biletimgo.com').split(',').map(h => h.trim()).filter(Boolean)
const viaRelay = (host: string) => !!RELAY && RELAY_HOSTS.some(h => host === h || host.endsWith(`.${h}`))

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'
// Bubilet lets in a program that says it is one, and asks one that claims to be a browser to prove it (since 25 December 2026).
const OPEN_BOT = `tekgise-bot/1.0 (+${SITE})`
export const agentFor = (host: string) => (host === 'bubilet.com.tr' || host.endsWith('.bubilet.com.tr') ? OPEN_BOT : UA)
// About two requests a second per host; TEKGISE_GAP_MS sets another gap, for every host.
const GAP_MS = Number(process.env.TEKGISE_GAP_MS) || 450
// Hosts with a gap of their own (see trickle.ts). For these a 429 is final: the caller decides when to come back.
const paced = new Map<string, number>()
export const setPace = (host: string, gap: number) => { paced.set(host, process.env.TEKGISE_GAP_MS ? GAP_MS : gap) }
/** How long to leave a host alone after a 429: what it asks for, up to five minutes, or else one minute, then two. */
const pauseAfter429 = (retryAfter: string | null, attempt: number) => (Number(retryAfter) > 0 ? Math.min(Number(retryAfter), 300) : 60 * (attempt + 1)) * 1000
const nextSlot = new Map<string, number>()

export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export class HttpError extends Error {
  status: number
  /** Seconds the seller asked us to wait, if it said. */
  retryAfter?: number
  constructor(status: number, url: string, retryAfter?: string | null) {
    super(`${status} ${url}`)
    this.status = status
    this.retryAfter = Number(retryAfter) || undefined
  }
}

export async function fetchText(url: string, init: RequestInit = {}): Promise<string> {
  const host = new URL(url).host
  const at = Math.max(Date.now(), nextSlot.get(host) ?? 0)
  nextSlot.set(host, at + (paced.get(host) ?? GAP_MS))
  await sleep(Math.max(0, at - Date.now()))
  for (let attempt = 0; ; attempt++) {
    let pause = 4000 * (attempt + 1)
    try {
      const options = { ...init, headers: { 'user-agent': agentFor(host), 'accept-language': 'tr-TR,tr;q=0.9', ...init.headers }, signal: AbortSignal.timeout(30000) }
      const res = viaRelay(host) ? await relayFetch(url, { ...options, dispatcher: RELAY } as any) as unknown as Response : await fetch(url, options)
      if (res.status === 429 && paced.has(host)) throw Object.assign(new HttpError(429, url, res.headers.get('retry-after')), { fatal: true })
      if (res.status === 429) {
        pause = pauseAfter429(res.headers.get('retry-after'), attempt)
        nextSlot.set(host, Math.max(nextSlot.get(host) ?? 0, Date.now() + pause))
      }
      if (res.status === 429 || res.status >= 500) throw new HttpError(res.status, url)
      if (!res.ok) throw Object.assign(new HttpError(res.status, url), { fatal: true })
      return await res.text()
    }
    catch (e: any) {
      if (e.fatal || attempt >= 2) throw e
      await sleep(pause)
    }
  }
}

export const fetchJson = async <T = any>(url: string, init: RequestInit = {}): Promise<T> => JSON.parse(await fetchText(url, init))

export function jsonLd(html: string): any[] {
  const out: any[] = []
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { out.push(JSON.parse(m[1]!)) }
    catch { /* sellers ship broken JSON-LD now and then */ }
  }
  return out.flat()
}

export const sitemapUrls = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]!)
