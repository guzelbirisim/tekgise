// Browser push notifications. A browser that turns them on hands over a subscription (an address at its push
// service plus keys); a message sent there wakes the site's service worker, which shows the notification.
import webpush from 'web-push'
import { db } from './db.ts'

export interface PushMessage { title: string, body: string, url: string, tag?: string }
interface Subscription { endpoint: string, keys: { p256dh: string, auth: string } }

/** The key pair that identifies this server to the push services. Made once and kept in the database. */
function vapid(): { publicKey: string, privateKey: string } {
  const d = db()
  const stored = (d.prepare(`select value from meta where key = 'vapid'`).get() as { value: string } | undefined)?.value
  if (stored) return JSON.parse(stored)
  const keys = webpush.generateVAPIDKeys()
  d.prepare(`insert into meta (key, value) values ('vapid', ?)`).run(JSON.stringify(keys))
  return keys
}

export const pushPublicKey = () => vapid().publicKey

// The server posts to whatever address a subscription names, so only the browsers' real push services are accepted.
// Otherwise a made-up subscription could point the server at any address it can reach.
const PUSH_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com']
const PUSH_SUFFIXES = ['.notify.windows.com', '.push.apple.com', '.push.services.mozilla.com']
export function isPushService(endpoint: unknown): boolean {
  try {
    const url = new URL(String(endpoint))
    // A hostname may be written with a trailing dot; it is the same host.
    const host = url.hostname.toLowerCase().replace(/\.$/, '')
    return url.protocol === 'https:' && !url.port && !url.username && (PUSH_HOSTS.includes(host) || PUSH_SUFFIXES.some(s => host.endsWith(s)))
  }
  catch { return false }
}

export function subscribe(profile: string, sub: Subscription): boolean {
  if (!isPushService(sub?.endpoint) || typeof sub.keys?.p256dh !== 'string' || typeof sub.keys?.auth !== 'string') return false
  db().prepare('insert or replace into push_subs (endpoint, profile, p256dh, auth, created_at) values (?, ?, ?, ?, ?)')
    .run(sub.endpoint, profile, sub.keys.p256dh, sub.keys.auth, new Date().toISOString())
  return true
}

/** A browser may only remove a subscription that belongs to its own profile. */
export const unsubscribe = (profile: string, endpoint: string) => db().prepare('delete from push_subs where endpoint = ? and profile = ?').run(endpoint, profile).changes > 0
const drop = (endpoint: string) => db().prepare('delete from push_subs where endpoint = ?').run(endpoint)
export const subscriptionCount = (profile: string) => (db().prepare('select count(*) as n from push_subs where profile = ?').get(profile) as { n: number }).n

/** Send one message to every browser a profile has turned notifications on in. Returns how many were delivered. */
export async function pushTo(profile: string, message: PushMessage): Promise<number> {
  const d = db()
  const subs = d.prepare('select endpoint, p256dh, auth from push_subs where profile = ?').all(profile) as { endpoint: string, p256dh: string, auth: string }[]
  if (!subs.length) return 0
  const keys = vapid()
  // The contact a push service can reach if this server misbehaves; the site's own address serves.
  const subject = process.env.TEKGISE_URL?.startsWith('https://') ? process.env.TEKGISE_URL : 'https://tekgise.guzelbirisim.com'
  let delivered = 0
  for (const s of subs) {
    if (!isPushService(s.endpoint)) { drop(s.endpoint); continue }
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message), {
        vapidDetails: { subject, publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 24 * 3600, urgency: 'normal',
      })
      delivered++
    }
    catch (e: any) {
      // 404 and 410 mean the browser has dropped the subscription; anything else may be temporary.
      if (e?.statusCode === 404 || e?.statusCode === 410) drop(s.endpoint)
    }
  }
  return delivered
}
