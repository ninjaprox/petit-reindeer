export interface Cell {
  x: number
  y: number
}

/** The 56-cell ring, clockwise, starting at the first player's entry cell. */
export const RING: Cell[] = [
  { x: 6, y: 13 },
  { x: 6, y: 12 },
  { x: 6, y: 11 },
  { x: 6, y: 10 },
  { x: 6, y: 9 },
  { x: 6, y: 8 },
  { x: 5, y: 8 },
  { x: 4, y: 8 },
  { x: 3, y: 8 },
  { x: 2, y: 8 },
  { x: 1, y: 8 },
  { x: 0, y: 8 },
  { x: 0, y: 7 },
  { x: 0, y: 6 },
  { x: 1, y: 6 },
  { x: 2, y: 6 },
  { x: 3, y: 6 },
  { x: 4, y: 6 },
  { x: 5, y: 6 },
  { x: 6, y: 6 },
  { x: 6, y: 5 },
  { x: 6, y: 4 },
  { x: 6, y: 3 },
  { x: 6, y: 2 },
  { x: 6, y: 1 },
  { x: 6, y: 0 },
  { x: 7, y: 0 },
  { x: 8, y: 0 },
  { x: 8, y: 1 },
  { x: 8, y: 2 },
  { x: 8, y: 3 },
  { x: 8, y: 4 },
  { x: 8, y: 5 },
  { x: 8, y: 6 },
  { x: 9, y: 6 },
  { x: 10, y: 6 },
  { x: 11, y: 6 },
  { x: 12, y: 6 },
  { x: 13, y: 6 },
  { x: 14, y: 6 },
  { x: 14, y: 7 },
  { x: 14, y: 8 },
  { x: 13, y: 8 },
  { x: 12, y: 8 },
  { x: 11, y: 8 },
  { x: 10, y: 8 },
  { x: 9, y: 8 },
  { x: 8, y: 8 },
  { x: 8, y: 9 },
  { x: 8, y: 10 },
  { x: 8, y: 11 },
  { x: 8, y: 12 },
  { x: 8, y: 13 },
  { x: 8, y: 14 },
  { x: 7, y: 14 },
  { x: 6, y: 14 },
]

/** Track cells where a piece cannot be captured. */
export const SAFE_RING_INDEX = new Set([0, 8, 14, 22, 28, 36, 42, 50])

/** Ring index where each seat enters the track. */
export const START_RING = [0, 14, 28, 42]

/** Top-left corner of each seat's 6x6 stable quadrant. */
export const BASE_ORIGIN: Cell[] = [
  { x: 0, y: 9 },
  { x: 0, y: 0 },
  { x: 9, y: 0 },
  { x: 9, y: 9 },
]

export const CENTER: Cell = { x: 7, y: 7 }

const HOME_LANES: Cell[][] = [
  [
    { x: 7, y: 13 },
    { x: 7, y: 12 },
    { x: 7, y: 11 },
    { x: 7, y: 10 },
    { x: 7, y: 9 },
    { x: 7, y: 8 },
  ],
  [
    { x: 1, y: 7 },
    { x: 2, y: 7 },
    { x: 3, y: 7 },
    { x: 4, y: 7 },
    { x: 5, y: 7 },
    { x: 6, y: 7 },
  ],
  [
    { x: 7, y: 1 },
    { x: 7, y: 2 },
    { x: 7, y: 3 },
    { x: 7, y: 4 },
    { x: 7, y: 5 },
    { x: 7, y: 6 },
  ],
  [
    { x: 13, y: 7 },
    { x: 12, y: 7 },
    { x: 11, y: 7 },
    { x: 10, y: 7 },
    { x: 9, y: 7 },
    { x: 8, y: 7 },
  ],
]

/** Ring cells a piece walks before turning into its home lane. */
export const RING_STEPS = 55
/** Total positions on a player's path, including the finish. */
export const PATH_LENGTH = RING_STEPS + 6 + 1
/** Position index of the finish (center). */
export const FINISH = PATH_LENGTH - 1
/** Highest position still on the shared ring. */
export const TRACK_END = RING_STEPS - 1

/** Full 58-cell path for a seat, ending at the center. */
export function seatPath(seat: number): Cell[] {
  const path: Cell[] = []
  for (let i = 0; i < RING_STEPS; i++) {
    path.push(RING[(START_RING[seat] + i) % RING.length])
  }
  path.push(...HOME_LANES[seat], CENTER)
  return path
}

/** Ring index a path position sits on, or -1 for home lane / finish. */
export function ringIndexAt(seat: number, pos: number): number {
  return pos <= TRACK_END ? (START_RING[seat] + pos) % RING.length : -1
}

/** Quarter turns of a seat's yard, so each stable backs onto the board edge. */
export function yardTurn(seat: number) {
  return Math.PI - (seat * Math.PI) / 2
}

/** Four resting spots inside a seat's stable, in the same yard layout for every seat. */
export function stableSpots(seat: number): Cell[] {
  const o = BASE_ORIGIN[seat]
  const c = Math.round(Math.cos(yardTurn(seat))),
    s = Math.round(Math.sin(yardTurn(seat)))
  // Yard space: the stable stands at -z, the nests open towards +z.
  return [
    [-1.25, -0.6],
    [1.25, -0.6],
    [-1.25, 1.5],
    [1.25, 1.5],
  ].map(([x, z]) => ({ x: o.x + 2.5 + x * c + z * s, y: o.y + 2.5 - x * s + z * c }))
}
