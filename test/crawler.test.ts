import { expect, it } from 'vitest'
import { isCrawler } from '../core/profile.ts'

it('knows crawlers by name and never mistakes a phone for one', () => {
  expect(isCrawler('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true)
  expect(isCrawler('Mozilla/5.0 (compatible; bingbot/2.0)')).toBe(true)
  expect(isCrawler('Mozilla/5.0 (Linux; Android 13; CUBOT P80) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36')).toBe(false)
  expect(isCrawler('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0')).toBe(false)
  expect(isCrawler(undefined)).toBe(false)
})
