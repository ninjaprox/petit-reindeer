import { expect, it } from 'vitest'
import { Box3, Mesh } from 'three'
import { TEAM_COLORS } from '@/game/theme'
import { footprint, parcel, reindeer, stable, star } from '@/scene/models'

it('bakes all four sets of painted parts with feet and parcels resting on the nest', () => {
  const shadow = footprint()
  for (const team of TEAM_COLORS) {
    const animal = reindeer(team)
    const gift = parcel(team)
    const { yard } = stable(team, shadow)
    for (const model of [animal, gift, yard]) {
      model.traverse((mesh) => {
        if (!(mesh instanceof Mesh)) return
        const { position, normal, color } = mesh.geometry.attributes
        expect(position.array.every(Number.isFinite)).toBe(true)
        expect(normal.count).toBe(position.count)
        if (mesh.material.vertexColors) expect(color.count).toBe(position.count)
      })
    }
    for (const occupant of [animal, gift]) {
      const bounds = new Box3().setFromObject(occupant)
      expect(bounds.min.y).toBeCloseTo(0)
      expect(bounds.max.y).toBeLessThan(1.3)
    }
    const bounds = new Box3().setFromObject(yard)
    expect(Math.max(-bounds.min.x, -bounds.min.z, bounds.max.x, bounds.max.z)).toBeLessThan(3)
  }
})

it('keeps both the flush inlay and folded destination visible from above', () => {
  for (const shape of [star(4, 0.245, 0), star(5, 0.495, 0.17)]) {
    const normals = shape.getAttribute('normal')
    for (let i = 0; i < normals.count; i++) expect(normals.getY(i)).toBeGreaterThanOrEqual(0)
  }
})
