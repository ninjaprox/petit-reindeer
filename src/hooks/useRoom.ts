import { useCallback, useRef, useState } from 'react'
import type { GameState } from '@/game/engine'
import { GuestRoom, HostRoom } from '@/net/room'
import type { ConnectionStatus, LobbyState } from '@/net/protocol'

export type Role = 'host' | 'guest'

export function useRoom() {
  const room = useRef<HostRoom | GuestRoom | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [lobby, setLobby] = useState<LobbyState | null>(null)
  const [state, setState] = useState<GameState | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [playerId, setPlayerId] = useState<string | null>(null)

  const reset = useCallback(() => {
    room.current?.destroy()
    room.current = null
    setRole(null)
    setLobby(null)
    setState(null)
    setStatus('idle')
    setPlayerId(null)
    setError(null)
  }, [])

  const hostGame = useCallback((name: string) => {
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
    })
  }, [])

  const joinGame = useCallback((code: string, name: string) => {
    room.current?.destroy()
    setError(null)
    setRole('guest')
    room.current = new GuestRoom(code, name, {
      onLobby: setLobby,
      onState: setState,
      onStatus: setStatus,
      onError: setError,
      onPlayerId: setPlayerId,
    })
  }, [])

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
    hostGame,
    joinGame,
    startGame,
    roll,
    move,
    leave,
    clearError: () => setError(null),
  }
}
