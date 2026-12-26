import { expect, it } from 'vitest'
import { agentFor } from '../core/http.ts'

it('tells Bubilet who is reading, and only Bubilet', () => {
  for (const host of ['www.bubilet.com.tr', 'bubilet.com.tr']) expect(agentFor(host)).toBe('tekgise-bot/1.0 (+https://tekgise.guzelbirisim.com)')
  for (const host of ['www.passo.com.tr', 'notbubilet.com.tr']) expect(agentFor(host)).toMatch(/^Mozilla/)
})
