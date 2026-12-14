import { describe, expect, it } from 'vitest'
import { rateLimited } from './turn.ts'

describe('turn endpoint rate limit', () => {
  it('allows five requests a minute per client', () => {
    const key = `client-${crypto.randomUUID()}`
    const start = 1_000_000
    for (let i = 0; i < 5; i++) expect(rateLimited(key, start + i)).toBe(0)
    expect(rateLimited(key, start + 5)).toBeGreaterThan(0)
  })

  it('resets after the window', () => {
    const key = `client-${crypto.randomUUID()}`
    for (let i = 0; i < 5; i++) rateLimited(key, 2_000_000)
    expect(rateLimited(key, 2_000_001)).toBeGreaterThan(0)
    expect(rateLimited(key, 2_060_001)).toBe(0)
  })

  it('counts clients separately', () => {
    const a = `client-${crypto.randomUUID()}`
    const b = `client-${crypto.randomUUID()}`
    for (let i = 0; i < 5; i++) rateLimited(a, 3_000_000)
    expect(rateLimited(a, 3_000_001)).toBeGreaterThan(0)
    expect(rateLimited(b, 3_000_001)).toBe(0)
  })

  it('evicts the oldest window when the map is full', () => {
    const now = 4_000_000
    const key = `client-${crypto.randomUUID()}`
    for (let i = 0; i < 5; i++) rateLimited(key, now)
    expect(rateLimited(key, now)).toBeGreaterThan(0)
    for (let i = 0; i < 20_000; i++) rateLimited(`flood-${i}-${crypto.randomUUID()}`, now)
    expect(rateLimited(key, now)).toBe(0)
  })
})
