import { describe, expect, it, vi } from 'vitest'
import type { DataConnection } from 'peerjs'
import { applyRoll, type GameState } from '@/game/engine'
import { HostRoom } from './room'

vi.mock('peerjs', () => ({
  default: class {
    on() {}
    destroy() {}
    reconnect() {}
  },
}))
vi.mock('./ice', () => ({ iceServers: () => Promise.resolve([]) }))

type Handler = (payload?: unknown) => void

/** Minimal stand-in for a PeerJS data connection. */
function fakeConn(peer: string) {
  const handlers = new Map<string, Handler>()
  const sent: unknown[] = []
  return {
    peer,
    open: true,
    sent,
    on(event: string, handler: Handler) {
      handlers.set(event, handler)
    },
    send(message: unknown) {
      sent.push(message)
    },
    emit(event: string, payload?: unknown) {
      handlers.get(event)?.(payload)
    },
  }
}

type Conn = ReturnType<typeof fakeConn>
type Internals = {
  players: {
    id: string
    name: string
    seat: number
    token: string
    peerId: string | null
    connected: boolean
  }[]
  state: GameState | null
  peer: unknown
  accept(conn: DataConnection): void
  start(player?: unknown): void
  roll(player?: unknown): void
  move(player: unknown, piece: number): void
}

function hostRoom() {
  const room = new HostRoom('Host', {
    onLobby: () => {},
    onState: () => {},
    onStatus: () => {},
    onError: () => {},
    onCode: () => {},
    onEmote: () => {},
  })
  const internal = room as unknown as Internals
  return { internal, opened: vi.waitFor(() => expect(internal.peer).not.toBeNull()) }
}

const asConn = (conn: Conn) => conn as unknown as DataConnection

describe('host authority', () => {
  it('ignores rolls and moves from a player who is not current', async () => {
    const { internal, opened } = hostRoom()
    await opened
    const guestConn = fakeConn('guest-peer')
    internal.accept(asConn(guestConn))
    guestConn.emit('data', { t: 'join', name: 'Guest', token: 'guest-token' })
    const host = internal.players[0]
    const guest = internal.players[1]
    internal.start(host)

    const before = internal.state
    internal.roll(guest)
    expect(internal.state).toBe(before)

    internal.state = applyRoll(before!, 6)
    expect(internal.state.phase).toBe('move')
    internal.move(guest, 0)
    expect(internal.state.players[0].pieces[0]).toBe(-1)
    internal.move(host, 0)
    expect(internal.state.players[0].pieces[0]).toBe(0)
  })

  it('relays preset emotes from a seat and drops anything else', async () => {
    const { internal, opened } = hostRoom()
    await opened
    const guestConn = fakeConn('peer-a')
    internal.accept(asConn(guestConn))
    guestConn.emit('data', { t: 'join', name: 'Guest', token: 'guest-token' })
    guestConn.sent.length = 0

    guestConn.emit('data', { t: 'emote', emoji: 'not a preset' })
    expect(guestConn.sent).toHaveLength(0)

    guestConn.emit('data', { t: 'emote', emoji: '🎄' })
    expect(guestConn.sent).toContainEqual({ t: 'emote', seat: 1, emoji: '🎄' })
  })

  it('returns the same seat when a guest reconnects with its token', async () => {
    const { internal, opened } = hostRoom()
    await opened
    const first = fakeConn('peer-a')
    internal.accept(asConn(first))
    first.emit('data', { t: 'join', name: 'Guest', token: 'secret' })
    const id = internal.players[1].id

    const second = fakeConn('peer-b')
    internal.accept(asConn(second))
    second.emit('data', { t: 'join', name: 'Guest again', token: 'secret' })

    expect(internal.players).toHaveLength(2)
    expect(internal.players[1]).toMatchObject({ id, peerId: 'peer-b', name: 'Guest again' })
  })

  it('rejects a wrong token and ignores a malformed join', async () => {
    const { internal, opened } = hostRoom()
    await opened
    const guestConn = fakeConn('peer-a')
    internal.accept(asConn(guestConn))
    guestConn.emit('data', { t: 'join', name: 'Guest', token: 'guest-token' })
    internal.start(internal.players[0])

    const intruder = fakeConn('peer-c')
    internal.accept(asConn(intruder))
    intruder.emit('data', { t: 'join', name: 'Mallory', token: 'wrong-token' })
    expect(internal.players).toHaveLength(2)
    expect(intruder.sent).toContainEqual({
      t: 'error',
      message: 'This game is already in progress.',
    })

    const malformed = fakeConn('peer-d')
    internal.accept(asConn(malformed))
    expect(() => malformed.emit('data', { t: 'join' })).not.toThrow()
    expect(internal.players).toHaveLength(2)
  })
})
