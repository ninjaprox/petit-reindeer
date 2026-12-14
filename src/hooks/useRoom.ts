import { useCallback, useRef, useState } from 'react'
import type { GameState } from '@/game/engine'
import { GuestRoom, HostRoom } from '@/net/room'
import type { ConnectionStatus, Emote, LobbyState } from '@/net/protocol'

export type Role = 'host' | 'guest'

export function useRoom() {
  const room = useRef<HostRoom | GuestRoom | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [lobby, setLobby] = useState<LobbyState | null>(null)
  const [state, setState] = useState<GameState | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [playerId, setPlayerId] = useState<string | null>(null)
  const [emote, setEmote] = useState<{ id: number; seat: number; emoji: Emote } | null>(null)
  const emoteSeq = useRef(0)
  const emoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const showEmote = useCallback((seat: number, emoji: Emote) => {
    if (emoteTimer.current) clearTimeout(emoteTimer.current)
    setEmote({ id: ++emoteSeq.current, seat, emoji })
    emoteTimer.current = setTimeout(() => setEmote(null), 2600)
  }, [])

  const reset = useCallback(() => {
    room.current?.destroy()
    room.current = null
    setRole(null)
    setLobby(null)
    setState(null)
    setStatus('idle')
    setPlayerId(null)
    setError(null)
    if (emoteTimer.current) clearTimeout(emoteTimer.current)
    emoteTimer.current = null
    setEmote(null)
  }, [])

  const hostGame = useCallback(
    (name: string) => {
      room.current?.destroy()
      setError(null)
      setRole('host')
      setPlayerId('host')
      room.current = new HostRoom(name, {
        onLobby: setLobby,
        onState: setState,
        onStatus: setStatus,
        onError: setError,
        onCode: () => {},
        onEmote: showEmote,
      })
    },
    [showEmote],
  )

  const joinGame = useCallback(
    (code: string, name: string) => {
      room.current?.destroy()
      setError(null)
      setRole('guest')
      room.current = new GuestRoom(code, name, {
        onLobby: setLobby,
        onState: setState,
        onStatus: setStatus,
        onError: setError,
        onPlayerId: setPlayerId,
        onEmote: showEmote,
      })
    },
    [showEmote],
  )

  const startGame = useCallback(() => {
    if (room.current instanceof HostRoom) room.current.start()
  }, [])

  const roll = useCallback(() => {
    if (room.current instanceof HostRoom) room.current.roll()
    else if (room.current instanceof GuestRoom) room.current.send({ t: 'roll' })
  }, [])

  const move = useCallback((piece: number) => {
    if (room.current instanceof HostRoom) room.current.move(undefined, piece)
    else if (room.current instanceof GuestRoom) room.current.send({ t: 'move', piece })
  }, [])

  const sendEmote = useCallback((emoji: Emote) => {
    if (room.current instanceof HostRoom) room.current.emote(emoji)
    else if (room.current instanceof GuestRoom) room.current.send({ t: 'emote', emoji })
  }, [])

  const leave = useCallback(() => reset(), [reset])

  const mySeat =
    state?.players.find((p) => p.id === playerId)?.seat ??
    lobby?.players.find((p) => p.id === playerId)?.seat ??
    null

  return {
    role,
    lobby,
    state,
    status,
    error,
    playerId,
    mySeat,
    emote,
    hostGame,
    joinGame,
    startGame,
    roll,
    move,
    sendEmote,
    leave,
    clearError: () => setError(null),
  }
}
