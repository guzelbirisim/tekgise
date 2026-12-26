import { SITE } from '../../core/site.ts'

// Pages read their own address from Nuxt's setting, which follows the server's.
export default defineNitroPlugin(() => { process.env.NUXT_PUBLIC_SITE_URL ??= SITE })
