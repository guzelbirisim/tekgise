import type { NuxtError } from '#app'

interface Seo { title: string, description?: string, path?: string, image?: string | null, index?: boolean, schema?: unknown[] }

/** Title, description, preview and canonical address of a page. Pages without a path are kept out of search engines. */
export function useSeo(read: () => Seo) {
  const site = useRuntimeConfig().public.siteUrl
  useHead(() => {
    const s = read()
    const url = s.path != null ? site + s.path : undefined
    const index = !!url && s.index !== false
    return {
      title: s.title,
      link: index ? [{ rel: 'canonical', href: url }] : [],
      meta: [
        { name: 'robots', content: index ? 'index, follow, max-image-preview:large' : 'noindex, follow' },
        ...(s.description ? [{ name: 'description', content: s.description }, { property: 'og:description', content: s.description }] : []),
        ...(url ? [{ property: 'og:url', content: url }] : []),
        { property: 'og:title', content: s.title },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'tekgişe' },
        { property: 'og:locale', content: 'tr_TR' },
        { property: 'og:image', content: s.image || `${site}/icon-512.png` },
        { name: 'twitter:card', content: s.image ? 'summary_large_image' : 'summary' },
      ],
      script: index && s.schema?.length ? [{ type: 'application/ld+json', innerHTML: scriptJson(s.schema) }] : [],
    }
  })
}

/** Answers "not found" instead of "OK" when the page's data does not exist, so dead pages leave search engines. */
export function useMissing(request: PromiseLike<{ error: Ref<NuxtError<unknown> | undefined | null> }>) {
  const event = useRequestEvent()
  if (import.meta.server) onServerPrefetch(async () => {
    const { error } = await request
    if (event && error.value?.statusCode === 404) setResponseStatus(event, 404)
  })
}
