import { sitemapPages } from '../../core/query.ts'

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Answers HEAD as well as GET: crawlers may ask whether it exists before reading it.
export default defineEventHandler((event) => {
  const base = siteBase(event)
  setHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setHeader(event, 'cache-control', 'public, max-age=3600')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapPages().map(p => `<url><loc>${xml(base + p.path)}</loc>${p.changed ? `<lastmod>${p.changed.slice(0, 10)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`
})
