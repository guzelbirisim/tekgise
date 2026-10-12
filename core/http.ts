// Polite HTTP for the connectors: a browser-like user agent, a timeout, and a fixed gap between requests to the same host.

import { fetch as relayFetch, ProxyAgent } from 'undici'
import { browserText, viaBrowser } from './browser.ts'

// Some sellers refuse data-centre addresses. When TEKGISE_RELAY points at a forward proxy on a home connection
// (scripts/home-proxy.mjs), requests to those sellers go through it; everything else goes out directly.
const RELAY = process.env.TEKGISE_RELAY ? new ProxyAgent(process.env.TEKGISE_RELAY) : undefined
const RELAY_HOSTS = (process.env.TEKGISE_RELAY_HOSTS ?? 'passo.com.tr,bubilet.com.tr,biletimgo.com').split(',').map(h => h.trim()).filter(Boolean)
const viaRelay = (host: string) => !!RELAY && RELAY_HOSTS.some(h => host === h || host.endsWith(`.${h}`))

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'
// About two requests a second per host; TEKGISE_GAP_MS slows it down if a seller starts refusing.
const GAP_MS = Number(process.env.TEKGISE_GAP_MS) || 450
const nextSlot = new Map<string, number>()

export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export class HttpError extends Error {
  status: number
  constructor(status: number, url: string) {
    super(`${status} ${url}`)
    this.status = status
  }
}

export async function fetchText(url: string, init: RequestInit = {}): Promise<string> {
  const host = new URL(url).host
  const at = Math.max(Date.now(), nextSlot.get(host) ?? 0)
  nextSlot.set(host, at + GAP_MS)
  await sleep(at - Date.now())
  for (let attempt = 0; ; attempt++) {
    try {
      if (viaBrowser(host)) return await browserText(url, init)
      const options = { ...init, headers: { 'user-agent': UA, 'accept-language': 'tr-TR,tr;q=0.9', ...init.headers }, signal: AbortSignal.timeout(30000) }
      const res = viaRelay(host) ? await relayFetch(url, { ...options, dispatcher: RELAY } as any) as unknown as Response : await fetch(url, options)
      if (res.status === 429 || res.status >= 500) throw new HttpError(res.status, url)
      if (!res.ok) throw Object.assign(new HttpError(res.status, url), { fatal: true })
      return await res.text()
    }
    catch (e: any) {
      if (e.fatal || attempt >= 2) throw e
      await sleep(4000 * (attempt + 1))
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
