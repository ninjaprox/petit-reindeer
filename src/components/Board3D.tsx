import { useEffect, useRef } from 'react'
import type { GameState } from '@/game/engine'
import { BoardScene } from '@/scene/boardScene'

interface Board3DProps {
  state: GameState
  room: string
  reconnecting: boolean
  mySeat: number | null
  onMove: (piece: number) => void
}

export function Board3D({ state, room, mySeat, onMove, reconnecting }: Board3DProps) {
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
    scene.current?.setState(state, mySeat)
  }, [state, mySeat])

  return <div ref={container} className="h-full w-full" aria-hidden="true" />
}
