import type { H3Event } from 'h3'
import { ensureProfile, isAdminKey, newProfileId } from '../../core/profile.ts'

const YEAR = 60 * 60 * 24 * 365

/** Saved events and alerts belong to a profile, which this browser's long-lived cookie points at. */
export function deviceId(event: H3Event): string {
  let id = getCookie(event, 'cihaz')
  if (!id || !/^[\w-]{20,}$/.test(id)) {
    id = newProfileId()
    setDevice(event, id)
  }
  ensureProfile(id)
  return id
}

export function setDevice(event: H3Event, id: string) {
  setCookie(event, 'cihaz', id, { maxAge: YEAR * 2, httpOnly: true, sameSite: 'lax', path: '/' })
}

/**
 * Corrections change what everyone sees, so they need the admin key (kept in a cookie after one visit to /yonetici).
 * Requests from this machine itself are trusted, so the owner never has to type it at home.
 */
export function isAdmin(event: H3Event): boolean {
  const loopback = (ip?: string) => !!ip && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip.trim())
  // Behind a proxy the socket is always local, so the forwarded address has to be local too.
  // A Cloudflare Tunnel also runs on this machine; it marks every visitor it brings in with their real address.
  const forwarded = (getRequestHeader(event, 'cf-connecting-ip') ?? getRequestHeader(event, 'x-forwarded-for'))?.split(',')[0]
  // The dev server hands requests over a pipe with no address, which only happens on this machine. In production a
  // request without an address is the server calling itself while rendering a page for someone else: never trusted.
  const socket = event.node.req.socket?.remoteAddress
  const local = (socket ? loopback(socket) : import.meta.dev) && (!forwarded || loopback(forwarded))
  return local || isAdminKey(getCookie(event, 'yonetici'))
}

export function requireAdmin(event: H3Event) {
  if (!isAdmin(event)) throw createError({ statusCode: 403, message: 'Bu işlem için yönetici anahtarı gerekli' })
}

export function siteBase(event: H3Event): string {
  return (process.env.TEKGISE_URL ?? getRequestURL(event).origin).replace(/\/$/, '')
}
