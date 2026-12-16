import { describe, expect, it } from 'vitest'
import {
  BASE_ORIGIN,
  CENTER,
  FINISH,
  PATH_LENGTH,
  RING,
  SAFE_RING_INDEX,
  START_RING,
  seatPath,
  stableSpots,
  yardTurn,
} from './board'
import { applyMove, applyRoll, createGame, legalMoves, passTurn, type GameState } from './engine'

const twoPlayers = [
  { id: 'a', name: 'Rudolph' },
  { id: 'b', name: 'Blitzen' },
]

function fresh(): GameState {
  return createGame(twoPlayers)
}

/** Put a piece somewhere without going through the rules. */
function place(state: GameState, seat: number, piece: number, pos: number): GameState {
  const players = state.players.map((p) => ({ ...p, pieces: [...p.pieces] }))
  players[seat].pieces[piece] = pos
  return { ...state, players }
}

/** Position on a seat's path that lands on a given ring cell. */
function pathPosOnRing(seat: number, ringIndex: number): number {
  return seatPath(seat).findIndex(
    (cell) => cell.x === RING[ringIndex].x && cell.y === RING[ringIndex].y,
  )
}

describe('board', () => {
  it('has 56 unique ring cells that all touch their neighbours', () => {
    expect(RING).toHaveLength(56)
    expect(new Set(RING.map((c) => `${c.x},${c.y}`)).size).toBe(56)
    RING.forEach((cell, i) => {
      const next = RING[(i + 1) % RING.length]
      expect(Math.abs(cell.x - next.x) + Math.abs(cell.y - next.y)).toBe(1)
    })
  })

  it('gives each seat a continuous path ending at the center', () => {
    const lastHome = [
      { x: 7, y: 8 },
      { x: 6, y: 7 },
      { x: 7, y: 6 },
      { x: 8, y: 7 },
    ]
    for (let seat = 0; seat < 4; seat++) {
      const path = seatPath(seat)
      expect(path).toHaveLength(PATH_LENGTH)
      expect(path[FINISH]).toEqual(CENTER)
      expect(path[FINISH - 1]).toEqual(lastHome[seat])
      expect(path[0]).toEqual(RING[START_RING[seat]])
      path.forEach((cell, i) => {
        if (i === 0) return
        const prev = path[i - 1]
        expect(Math.abs(cell.x - prev.x) + Math.abs(cell.y - prev.y)).toBe(1)
      })
    }
  })

  it('lays out every stable yard the same way, turned to its seat', () => {
    const local = (seat: number) =>
      stableSpots(seat).map(({ x, y }) => {
        const dx = x - BASE_ORIGIN[seat].x - 2.5,
          dy = y - BASE_ORIGIN[seat].y - 2.5,
          t = yardTurn(seat)
        return [dx * Math.cos(t) - dy * Math.sin(t), dx * Math.sin(t) + dy * Math.cos(t)]
      })
    for (let seat = 1; seat < 4; seat++)
      local(seat).forEach(([x, z], i) => {
        expect(x).toBeCloseTo(local(0)[i][0])
        expect(z).toBeCloseTo(local(0)[i][1])
      })
  })

  it('keeps stable spots inside their quadrant', () => {
    for (let seat = 0; seat < 4; seat++) {
      const o = BASE_ORIGIN[seat]
      for (const spot of stableSpots(seat)) {
        expect(spot.x).toBeGreaterThan(o.x)
        expect(spot.x).toBeLessThan(o.x + 6)
        expect(spot.y).toBeGreaterThan(o.y)
        expect(spot.y).toBeLessThan(o.y + 6)
      }
    }
  })

  it('marks each start as a safe cell', () => {
    START_RING.forEach((index) => expect(SAFE_RING_INDEX.has(index)).toBe(true))
  })
})

describe('turns', () => {
  it('needs a six to leave the stable', () => {
    const after = applyRoll(fresh(), 3)
    expect(after.current).toBe(1)
    expect(after.dice).toBeNull()
    expect(after.phase).toBe('roll')

    const rolled = applyRoll(fresh(), 6)
    expect(rolled.phase).toBe('move')
    expect(legalMoves(rolled)).toHaveLength(4)
    expect(legalMoves(rolled)[0]).toEqual({ piece: 0, to: 0 })
  })

  it('grants another roll after a six', () => {
    let state = applyRoll(fresh(), 6)
    state = applyMove(state, 0)
    expect(state.current).toBe(0)
    expect(state.phase).toBe('roll')
    expect(state.players[0].pieces[0]).toBe(0)
  })

  it('forfeits the turn after three sixes in a row', () => {
    let state = fresh()
    state = applyRoll(state, 6)
    state = applyMove(state, 0)
    state = applyRoll(state, 6)
    state = applyMove(state, 1)
    state = applyRoll(state, 6)
    expect(state.current).toBe(1)
    expect(state.sixes).toBe(0)
    expect(state.dice).toBeNull()
  })

  it('does not move past the finish', () => {
    let state = place(fresh(), 0, 0, FINISH - 2)
    state = applyRoll(state, 3)
    expect(legalMoves(state)).toEqual([])
    expect(state.current).toBe(1)
  })

  it('passes the turn on demand', () => {
    const state = passTurn(fresh())
    expect(state.current).toBe(1)
    expect(state.turn).toBe(1)
  })
})

describe('captures', () => {
  it('sends an opponent back to the stable on an unsafe cell', () => {
    const ringIndex = 5
    const target = pathPosOnRing(1, ringIndex)
    let state = place(fresh(), 0, 0, pathPosOnRing(0, ringIndex) - 1)
    state = place(state, 1, 0, target)
    state = applyRoll(state, 1)
    state = applyMove(state, 0)
    expect(state.players[0].pieces[0]).toBe(pathPosOnRing(0, ringIndex))
    expect(state.players[1].pieces[0]).toBe(-1)
  })

  it('sends every stacked opponent home and keeps the turn', () => {
    const ringIndex = 5
    const target = pathPosOnRing(1, ringIndex)
    let state = place(fresh(), 0, 0, pathPosOnRing(0, ringIndex) - 1)
    state = place(state, 1, 0, target)
    state = place(state, 1, 1, target)
    state = applyRoll(state, 1)
    state = applyMove(state, 0)
    expect(state.players[1].pieces.slice(0, 2)).toEqual([-1, -1])
    expect(state.current).toBe(0)
    expect(state.lastMove?.captured).toBe(2)
  })

  it('never captures its own reindeer', () => {
    const ringIndex = 5
    let state = place(fresh(), 0, 0, pathPosOnRing(0, ringIndex) - 1)
    state = place(state, 0, 1, pathPosOnRing(0, ringIndex))
    state = applyRoll(state, 1)
    state = applyMove(state, 0)
    expect(state.players[0].pieces[1]).toBe(pathPosOnRing(0, ringIndex))
  })

  it('does not capture on a safe cell', () => {
    const ringIndex = 8
    const target = pathPosOnRing(1, ringIndex)
    let state = place(fresh(), 0, 0, pathPosOnRing(0, ringIndex) - 1)
    state = place(state, 1, 0, target)
    state = applyRoll(state, 1)
    state = applyMove(state, 0)
    expect(state.players[0].pieces[0]).toBe(pathPosOnRing(0, ringIndex))
    expect(state.players[1].pieces[0]).toBe(target)
  })
})

describe('winning', () => {
  it('ends the game when every piece reaches the center', () => {
    let state = fresh()
    for (let piece = 0; piece < 3; piece++) state = place(state, 0, piece, FINISH)
    state = place(state, 0, 3, FINISH - 1)
    state = applyRoll(state, 1)
    state = applyMove(state, 3)
    expect(state.phase).toBe('over')
    expect(state.winner).toBe(0)
    expect(state.players[0].pieces).toEqual([FINISH, FINISH, FINISH, FINISH])
  })
})
