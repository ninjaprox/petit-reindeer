import {
  FINISH,
  RING,
  SAFE_RING_INDEX,
  TRACK_END,
  ringIndexAt,
  seatPath,
  stableSpots,
} from './board'

export const PIECES_PER_PLAYER = 4
export const MAX_PLAYERS = 4
export const STABLE = -1

export type Phase = 'roll' | 'move' | 'over'

export interface GamePlayer {
  id: string
  name: string
  seat: number
  /** Path position per piece: -1 in stable, 0..57 on path, 57 finished. */
  pieces: number[]
}

export interface LastMove {
  seat: number
  piece: number
  from: number
  to: number
  captured: number
}

export interface GameState {
  players: GamePlayer[]
  current: number
  dice: number | null
  phase: Phase
  sixes: number
  winner: number | null
  lastMove: LastMove | null
  turn: number
}

export interface PlayerSeed {
  id: string
  name: string
}

export interface Move {
  piece: number
  to: number
}

export function createGame(seeds: PlayerSeed[]): GameState {
  if (seeds.length < 2 || seeds.length > MAX_PLAYERS) {
    throw new Error(`Need 2 to ${MAX_PLAYERS} players`)
  }
  return {
    players: seeds.map((seed, seat) => ({
      ...seed,
      seat,
      pieces: Array.from({ length: PIECES_PER_PLAYER }, () => STABLE),
    })),
    current: 0,
    dice: null,
    phase: 'roll',
    sixes: 0,
    winner: null,
    lastMove: null,
    turn: 0,
  }
}

/** Crypto-random die, for the authoritative host. */
export function rollDie(): number {
  const value = crypto.getRandomValues(new Uint32Array(1))[0]
  return (value % 6) + 1
}

export function legalMoves(state: GameState): Move[] {
  if (state.phase !== 'move' || state.dice === null) return []
  const die = state.dice
  const moves: Move[] = []
  state.players[state.current].pieces.forEach((pos, piece) => {
    if (pos === FINISH) return
    if (pos === STABLE) {
      if (die === 6) moves.push({ piece, to: 0 })
      return
    }
    if (pos + die <= FINISH) moves.push({ piece, to: pos + die })
  })
  return moves
}

function nextTurn(state: GameState): GameState {
  return {
    ...state,
    current: (state.current + 1) % state.players.length,
    dice: null,
    phase: 'roll',
    sixes: 0,
    turn: state.turn + 1,
  }
}

export function applyRoll(state: GameState, value: number): GameState {
  if (state.phase !== 'roll' || state.winner !== null) return state
  const sixes = value === 6 ? state.sixes + 1 : 0
  if (sixes === 3) return nextTurn({ ...state, sixes })
  const rolled = { ...state, dice: value, sixes, phase: 'move' as Phase }
  if (legalMoves(rolled).length === 0) return nextTurn(rolled)
  return rolled
}

export function applyMove(state: GameState, piece: number): GameState {
  const move = legalMoves(state).find((m) => m.piece === piece)
  if (!move) return state
  const player = state.players[state.current]
  const from = player.pieces[piece]
  const players = state.players.map((p) => ({ ...p, pieces: [...p.pieces] }))
  players[state.current].pieces[piece] = move.to

  let captured = 0
  const ringIndex = ringIndexAt(state.current, move.to)
  if (ringIndex >= 0 && !SAFE_RING_INDEX.has(ringIndex)) {
    players.forEach((p, seat) => {
      if (seat === state.current) return
      p.pieces = p.pieces.map((pos) => {
        if (pos >= 0 && pos <= TRACK_END && ringIndexAt(seat, pos) === ringIndex) {
          captured++
          return STABLE
        }
        return pos
      })
    })
  }

  const finished = players[state.current].pieces.every((pos) => pos === FINISH)
  const base: GameState = {
    ...state,
    players,
    lastMove: { seat: state.current, piece, from, to: move.to, captured },
    phase: finished ? 'over' : state.phase,
    winner: finished ? state.current : null,
  }
  if (finished) return { ...base, dice: null }

  const extraTurn = state.dice === 6 || captured > 0
  if (extraTurn) return { ...base, dice: null, phase: 'roll' }
  return nextTurn(base)
}

/** Forfeit the current turn, e.g. when a player disconnected. */
export function passTurn(state: GameState): GameState {
  if (state.phase === 'over') return state
  return nextTurn(state)
}

/** Cell on the 15x15 grid where a piece is drawn. */
export function pieceCell(state: GameState, seat: number, piece: number) {
  const pos = state.players[seat].pieces[piece]
  if (pos === STABLE) return stableSpots(seat)[piece]
  if (pos === FINISH) return { x: 7, y: 7 }
  return seatPath(seat)[pos]
}

/** Absolute ring cell for a path position, for grouping stacks. */
export function cellKey(seat: number, pos: number): string {
  if (pos === STABLE) return `stable-${seat}`
  if (pos === FINISH) return 'finish'
  const ringIndex = ringIndexAt(seat, pos)
  if (ringIndex >= 0) {
    const cell = RING[ringIndex]
    return `${cell.x},${cell.y}`
  }
  return `home-${seat}-${pos}`
}
