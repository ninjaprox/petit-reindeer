import { describe, expect, it } from 'vitest'
import { parseIceServers } from './ice'

describe('ice servers', () => {
  it('passes through the TURN endpoint payload', () => {
    const servers = [
      { urls: 'turn:turn.cloudflare.com:3478?transport=udp', username: 'u', credential: 'c' },
    ]
    expect(parseIceServers({ iceServers: servers })).toEqual(servers)
  })

  it.each([null, {}, { iceServers: [] }, { iceServers: 'nope' }])(
    'falls back to STUN for %j',
    (payload) => {
      expect(parseIceServers(payload)).toEqual([{ urls: 'stun:stun.cloudflare.com:3478' }])
    },
  )
})
