import { FINISH, SAFE_RING_INDEX, ringIndexAt } from '@/game/board'
import { PIECES_PER_PLAYER, STABLE, legalMoves, type GameState, type LastMove } from '@/game/engine'

export type Transition =
  | { kind: 'snap' | 'unchanged' }
  | { kind: 'move'; actor: number; move: LastMove; victims: number[] }

/** LastMove persists through rolls. Only illustrate a witnessed change, never replay history. */
export function classifyTransition(previous: GameState | null, next: GameState): Transition {
  const snap = { kind: 'snap' } as const
  if (!previous || previous.players.length !== next.players.length || next.turn < previous.turn)
    return snap
  const changed: number[] = []
  for (const player of next.players) {
    const before = previous.players[player.seat]
    if (before.id !== player.id) return snap
    player.pieces.forEach((pos, piece) => {
      if (before.pieces[piece] !== pos) changed.push(player.seat * PIECES_PER_PLAYER + piece)
    })
  }
  if (!changed.length) return { kind: 'unchanged' }
  const move = next.lastMove
  if (
    !move ||
    previous.current !== move.seat ||
    next.turn > previous.turn + 1 ||
    !legalMoves(previous).some((m) => m.piece === move.piece && m.to === move.to) ||
    previous.players[move.seat].pieces[move.piece] !== move.from ||
    next.players[move.seat].pieces[move.piece] !== move.to
  )
    return snap

  const actor = move.seat * PIECES_PER_PLAYER + move.piece
  const victims = changed.filter((id) => id !== actor)
  if (victims.length !== move.captured) return snap
  const ring = ringIndexAt(move.seat, move.to)
  for (const id of victims) {
    const seat = Math.floor(id / PIECES_PER_PLAYER)
    const piece = id % PIECES_PER_PLAYER
    const pos = previous.players[seat].pieces[piece]
    if (
      seat === move.seat ||
      ring < 0 ||
      SAFE_RING_INDEX.has(ring) ||
      pos < 0 ||
      ringIndexAt(seat, pos) !== ring ||
      next.players[seat].pieces[piece] !== STABLE
    )
      return snap
  }
  return { kind: 'move', move, actor, victims }
}

export function timing(from: number, to: number) {
  const steps = to - from
  if (to === STABLE) return { kind: 'return', prep: 55, impact: 365, duration: 440 } as const
  if (from === STABLE) return { kind: 'exit', prep: 65, impact: 400, duration: 480 } as const
  if (to === FINISH) {
    const impact = 276 + 44 * steps
    return { kind: 'finish', prep: 40, impact, duration: impact + 380 } as const
  }
  const impact = 120 + steps * 80
  return { kind: 'run', prep: 40, impact, duration: impact + 80 } as const
}

export type Timing = ReturnType<typeof timing>
export const progress = (elapsed: number, duration: number) =>
  Math.min(1, Math.max(0, elapsed / duration))

/** Fractional waypoint index, plus a local pose. Negative time holds victims until impact. */
export function sample(t: Timing, elapsed: number, steps: number, variation = 0) {
  const travel = progress(elapsed - t.prep, t.impact - t.prep) * steps
  const index = Math.min(Math.floor(travel), steps - 1)
  const fraction = travel - index
  const bound = 4 * fraction * (1 - fraction)
  const prepare = progress(elapsed, t.prep)
  const settle = progress(elapsed - t.impact, t.duration - t.impact)
  const gather = t.kind === 'finish' ? progress(elapsed - t.impact, 180) : 0
  const height =
    t.kind === 'exit'
      ? 0.86
      : t.kind === 'return'
        ? 1.1 + 0.1 * variation
        : t.kind === 'finish' && index === steps - 1
          ? 0.52
          : steps === 1
            ? 0.3
            : index === steps - 1
              ? 0.25
              : 0.19
  const pitch = t.kind === 'return' ? -0.34 : 0.16
  return {
    index,
    fraction,
    travel: travel / steps,
    gather,
    lift: height * bound + gather * 0.58,
    pitch: pitch * (prepare * (1 - settle) - 2 * fraction * bound) - gather * 0.35,
    squash: 0.065 * (Math.sin(prepare * Math.PI) + Math.sin(settle * Math.PI)),
  }
}
