// Dates are plain "2026-10-17" strings in Istanbul time; arithmetic is done in UTC so DST never matters.

export function todayIso(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul', dateStyle: 'short' }).format(new Date())
}

const asDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`)

export function addDays(iso: string, n: number): string {
  const d = asDate(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Monday = 1 … Sunday = 7. */
export const weekday = (iso: string) => asDate(iso).getUTCDay() || 7

export const PRESETS = [
  { id: 'bugun', label: 'Bugün' },
  { id: 'yarin', label: 'Yarın' },
  { id: 'hafta-sonu', label: 'Bu hafta sonu' },
  { id: 'bu-hafta', label: 'Bu hafta' },
  { id: 'bu-ay', label: 'Bu ay' },
] as const
export type PresetId = typeof PRESETS[number]['id']

export function presetRange(id: string): { from: string, to: string } | null {
  const t = todayIso()
  const wd = weekday(t)
  switch (id) {
    case 'bugun': return { from: t, to: t }
    case 'yarin': return { from: addDays(t, 1), to: addDays(t, 1) }
    // Friday night counts as the weekend.
    case 'hafta-sonu': return { from: wd >= 5 ? t : addDays(t, 5 - wd), to: addDays(t, 7 - wd) }
    case 'bu-hafta': return { from: t, to: addDays(t, 7 - wd) }
    case 'bu-ay': {
      const d = asDate(t)
      const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 12))
      return { from: t, to: last.toISOString().slice(0, 10) }
    }
    default: return null
  }
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', ...opts })
const DAY_LONG = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
const DAY_SHORT = fmt({ day: 'numeric', month: 'long' })
const WEEKDAY_SHORT = fmt({ weekday: 'short' })
const MONTH_SHORT = fmt({ month: 'short' })

/** "17 Ekim Cumartesi", or "Bugün" / "Yarın" when it is. */
export function dayLabel(iso: string, relative = true): string {
  const day = iso.slice(0, 10)
  if (relative && day === todayIso()) return 'Bugün'
  if (relative && day === addDays(todayIso(), 1)) return 'Yarın'
  const parts = DAY_LONG.formatToParts(asDate(day))
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? ''
  return `${get('day')} ${get('month')} ${get('weekday')}`
}

export const dayShort = (iso: string) => DAY_SHORT.format(asDate(iso))
export const weekdayShort = (iso: string) => WEEKDAY_SHORT.format(asDate(iso))
export const monthShort = (iso: string) => MONTH_SHORT.format(asDate(iso))
export const dayNumber = (iso: string) => Number(iso.slice(8, 10))
export const timeOf = (iso: string) => iso.slice(11, 16)

export function rangeLabel(from: string, to: string): string {
  if (from === to) return dayLabel(from)
  if (from.slice(0, 7) === to.slice(0, 7)) return `${dayNumber(from)}–${dayShort(to)}`
  return `${dayShort(from)} – ${dayShort(to)}`
}
