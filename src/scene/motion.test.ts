import { describe, expect, it } from 'vitest'
import { FINISH, RING_STEPS } from '@/game/board'
import { applyMove, applyRoll, createGame, STABLE } from '@/game/engine'
import { classifyTransition, sample, timing } from '@/scene/motion'

function game(from = STABLE, opponents: number[] = []) {
  const state = createGame(['a', 'b'].map((id) => ({ id, name: id })))
  state.players[0].pieces[0] = from
  opponents.forEach((pos, i) => (state.players[1].pieces[i] = pos))
  return state
}

describe('snapshot playback', () => {
  it.each([
    [STABLE, 6, 'exit'],
    [3, 1, 'run'],
    [2, 6, 'run'],
    [RING_STEPS - 2, 4, 'run'],
    [FINISH - 3, 3, 'finish'],
  ])('follows position %i + %i', (from, die, kind) => {
    const before = applyRoll(game(Number(from)), Number(die))
    const after = applyMove(before, 0)
    const event = classifyTransition(before, after)
    expect(event.kind).toBe('move')
    if (event.kind !== 'move') return
    const { move } = event
    expect(timing(move.from, move.to).kind).toBe(kind)
    expect(classifyTransition(after, structuredClone(after)).kind).toBe('unchanged')
    expect(classifyTransition(after, applyRoll(after, 6)).kind).toBe('unchanged')
  })
  it('identifies individual victims, not occupants of a safe square', () => {
    for (const [die, victims] of [
      [2, [4]],
      [4, [5, 6]],
      [5, []],
    ] as const) {
      const before = applyRoll(game(3, [47, 49, 49, 50]), die)
      const after = applyMove(before, 0)
      expect(classifyTransition(before, after)).toMatchObject({ kind: 'move', victims })
      after.players[1].pieces[3] = STABLE
      expect(
        classifyTransition(before, {
          ...after,
          lastMove: { ...after.lastMove!, captured: victims.length + 1 },
        }).kind,
      ).toBe('snap')
    }
  })
  it('accepts extra rolls in the same turn but not skipped moves or roster changes', () => {
    const a = applyRoll(game(), 6),
      b = applyRoll(applyMove(a, 0), 6),
      c = applyMove(b, 0)
    expect(c.turn).toBe(a.turn)
    expect(classifyTransition(a, b).kind).toBe('move')
    expect(classifyTransition(b, c).kind).toBe('move')
    expect(classifyTransition(a, c).kind).toBe('snap')
    c.players[1].id = 'new'
    expect(classifyTransition(b, c).kind).toBe('snap')
  })
  it('settles initial gifts and rematch, animates a winning finish once', () => {
    const state = game(FINISH - 1)
    state.players[0].pieces.fill(FINISH, 1)
    const before = applyRoll(state, 1),
      won = applyMove(before, 0)
    expect(classifyTransition(null, before).kind).toBe('snap')
    expect(classifyTransition(before, won).kind).toBe('move')
    expect(classifyTransition(won, won).kind).toBe('unchanged')
    expect(classifyTransition(won, game()).kind).toBe('snap')
  })
  it('visits every waypoint and clamps before launch and after landing', () => {
    for (const [from, to] of [
      [STABLE, 0],
      [2, 8],
      [54, 58],
      [60, FINISH],
      [7, STABLE],
    ]) {
      const t = timing(from, to),
        steps = Math.max(1, to - from)
      expect(sample(t, -100, steps)).toMatchObject({ travel: 0, lift: 0 })
      for (let i = 0; i <= steps; i++) {
        const pose = sample(t, t.prep + ((t.impact - t.prep) * i) / steps, steps)
        expect(pose.index + pose.fraction).toBeCloseTo(i)
        expect(Object.values(pose).every(Number.isFinite)).toBe(true)
      }
      expect(sample(t, 10000, steps)).toMatchObject({
        travel: 1,
        fraction: 1,
        gather: to === FINISH ? 1 : 0,
      })
    }
  })
})
