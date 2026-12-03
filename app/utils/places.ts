// Display side of İstanbul's districts; the lists themselves live in core/istanbul.ts.
import { ISTANBUL_DISTRICTS, sideOfDistrict } from '../../core/istanbul.ts'
import type { Side } from '../../core/istanbul.ts'

export { ISTANBUL_DISTRICTS, sideOfDistrict }
export type { Side }
export const SIDES: Side[] = ['Avrupa', 'Anadolu']

/** Where the search looks, as a locative phrase: "Kadıköy'de", "Anadolu yakasında", "İstanbul ve İzmir'de", "Türkiye'de". */
export function placeText(s: { cities: string[], side: string, districts: string[] }): string {
  const d = s.districts
  if (d.length) return d.length > 3 ? `İstanbul'da ${d.length} ilçede` : joinNames([...d.slice(0, -1), locative(d.at(-1)!)])
  if (s.side) return `${s.side} yakasında`
  const c = s.cities
  if (!c.length) return 'Türkiye\'de'
  if (c.length > 3) return `${c.length} şehirde`
  return joinNames([...c.slice(0, -1), locative(c.at(-1)!)])
}
