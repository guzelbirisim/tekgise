import { expect, it } from 'vitest'
import { newHome } from '../core/site.ts'

const to = (host: string, path: string, old = ['old.example']) => newHome(host, path, old, 'https://new.example')

it('leads pages of an old domain to the same page on the new one', () => {
  expect(to('old.example', '/etkinlik/a-1?x=2')).toBe('https://new.example/etkinlik/a-1?x=2')
  expect(to('OLD.example', '/')).toBe('https://new.example/')
  expect(to('old.example', '//evil.example/')).toBe('https://new.example//evil.example/')
})
it('leaves everything else alone', () => {
  for (const path of ['/api/status', '/_nuxt/a.js', '/takvim/k.ics', '/sw.js', '/google024dfd6f9b074715.html']) expect(to('old.example', path)).toBeNull()
  expect(to('new.example', '/')).toBeNull()
  expect(to('old.example', '/', [])).toBeNull()
  expect(to('new.example', '/', ['new.example'])).toBeNull()
})
