import { describe, expect, it } from 'vitest'
import { EMOTES, isEmote } from './protocol'

describe('emotes', () => {
  it('accepts every preset', () => {
    for (const emoji of EMOTES) expect(isEmote(emoji)).toBe(true)
  })

  it.each(['🦄', '', 'free text', null, 42])('rejects %j', (value) => {
    expect(isEmote(value)).toBe(false)
  })
})
