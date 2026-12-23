import type { H3Event } from 'h3'
import { ensureProfile, isAdminKey, isCrawler, newProfileId } from '../../core/profile.ts'

const YEAR = 60 * 60 * 24 * 365

/** Saved events and alerts belong to a profile, which this browser's long-lived cookie points at. */
export function deviceId(event: H3Event): string {
  let id = getCookie(event, 'cihaz')
  if (!id || !/^[\w-]{20,}$/.test(id)) {
    id = newProfileId()
    // A crawler keeps no cookies and would leave a profile behind on every visit. It gets an id that is stored nowhere
    // and belongs to nobody, and can change nothing. Anyone may claim to be one; that only loses them their own profile.
    if (isCrawler(getRequestHeader(event, 'user-agent'))) {
      if (event.method !== 'GET' && event.method !== 'HEAD') throw createError({ statusCode: 403, message: 'Bu işlem tarayıcı botlarına kapalı' })
      return id
    }
    setDevice(event, id)
  }
  ensureProfile(id)
  return id
}

export function setDevice(event: H3Event, id: string) {
  setCookie(event, 'cihaz', id, { maxAge: YEAR * 2, httpOnly: true, sameSite: 'lax', path: '/' })
}

/**
 * Corrections change what everyone sees, so they need the admin key, kept in a cookie after it is entered on /cihazlar.
 *
 * While developing (`pnpm dev`) the machine itself is trusted, so nothing has to be typed. A built server never
 * trusts an address: behind a tunnel or proxy every visitor arrives from localhost, and the headers that say
 * otherwise can be forged.
 */
export function isAdmin(event: H3Event): boolean {
  if (isAdminKey(getCookie(event, 'yonetici'))) return true
  if (!import.meta.dev) return false
  const loopback = (ip?: string) => !!ip && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip.trim())
  // The dev server hands requests over a pipe with no address; a forwarded address, if any, must be local too.
  const socket = event.node.req.socket?.remoteAddress
  const forwarded = getRequestHeader(event, 'x-forwarded-for')?.split(',').map(p => p.trim()) ?? []
  return (!socket || loopback(socket)) && forwarded.every(loopback)
}

export function requireAdmin(event: H3Event) {
  if (!isAdmin(event)) throw createError({ statusCode: 403, message: 'Bu işlem için yönetici anahtarı gerekli' })
}

export function siteBase(event: H3Event): string {
  return (process.env.TEKGISE_URL ?? getRequestURL(event).origin).replace(/\/$/, '')
}
