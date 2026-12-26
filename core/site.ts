// Where the site lives. TEKGISE_URL is set on the server; moving to another domain is a change there, not here.
const url = process.env.TEKGISE_URL
export const SITE = url?.startsWith('https://') ? url.replace(/\/+$/, '') : 'https://tekgise.guzelbirisim.com'

/** Domains the site used to be at, whose pages lead to the same page here (comma-separated host names). */
export const OLD_HOSTS = (process.env.TEKGISE_OLD_HOSTS ?? '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean)

/** Where a page opened at an old domain is now, or null. What is not a page keeps answering there: open tabs, calendar subscriptions and checks still ask for it. */
export function newHome(host: string, path: string, oldHosts = OLD_HOSTS, site = SITE): string | null {
  if (!oldHosts.includes(host.toLowerCase()) || oldHosts.includes(new URL(site).host)) return null
  return /^\/(api|_nuxt|takvim|poster)\/|^\/(sw\.js|google[0-9a-f]+\.html)$/.test(path.split('?')[0]!) ? null : site + path
}
