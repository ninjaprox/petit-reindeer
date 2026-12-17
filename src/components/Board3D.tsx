import { useEffect, useRef } from 'react'
import type { GameState } from '@/game/engine'
import type { Emote } from '@/net/protocol'
import { BoardScene } from '@/scene/boardScene'

interface Board3DProps {
  state: GameState
  room: string
  reconnecting: boolean
  mySeat: number | null
  emote: { id: number; seat: number; emoji: Emote } | null
  onMove: (piece: number) => void
}

export function Board3D({ state, room, mySeat, emote, onMove, reconnecting }: Board3DProps) {
  const container = useRef<HTMLDivElement>(null)
  const scene = useRef<BoardScene | null>(null)
  const moveRef = useRef(onMove)
  useEffect(() => {
    moveRef.current = onMove
  }, [onMove])

  useEffect(() => {
    if (!container.current) return
    const board = new BoardScene(container.current, room, (piece) => moveRef.current(piece))
    scene.current = board
    return () => {
      board.dispose()
      scene.current = null
    }
  }, [room])

  useEffect(() => {
    if (reconnecting) scene.current?.suspendMotion()
  }, [reconnecting])

  useEffect(() => {
    if (emote) scene.current?.showEmote(emote.seat, emote.emoji)
  }, [emote])

  useEffect(() => {
    scene.current?.setState(state, mySeat)
  }, [state, mySeat])

  return <div ref={container} className="h-full w-full" aria-hidden="true" />
}
