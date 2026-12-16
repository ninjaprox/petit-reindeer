import { expect, it } from 'vitest'
import { AnimationMixer, Box3, LoopOnce, Mesh, type Material, SkinnedMesh, Vector3 } from 'three'
import { TEAM_COLORS } from '@/game/theme'
import { breedLoader, footprint, parcel, reindeer, stable, star } from '@/scene/models'

const herd = import.meta.glob<string>('@/assets/reindeer/*.glb', {
  query: '?inline',
  import: 'default',
  eager: true,
})

it('ships breeds that stand on the cell, wear a tinted scarf and stay under 1.3 in every clip', async () => {
  const files = Object.entries(herd)
  expect(files.length).toBeGreaterThanOrEqual(4)
  for (const [file, data] of files) {
    const breed = await breedLoader.parseAsync(await (await fetch(data)).arrayBuffer(), '')
    expect(breed.animations.map((clip) => clip.name).sort()).toEqual([
      'Idle_Breathe',
      'Idle_LookAround',
      'Idle_Paw',
    ])
    const { animal, body } = reindeer(breed, TEAM_COLORS[1])
    const scarf = body.find((mesh) => (mesh.material as Material).name === 'Team')
    expect(scarf, file).toBeDefined()
    expect(body.every((mesh) => mesh instanceof SkinnedMesh)).toBe(true)
    const bounds = () => {
      animal.updateMatrixWorld(true)
      const box = new Box3(),
        point = new Vector3()
      for (const mesh of body as SkinnedMesh[]) {
        const position = mesh.geometry.getAttribute('position')
        for (let i = 0; i < position.count; i++)
          box.expandByPoint(
            mesh
              .applyBoneTransform(i, point.fromBufferAttribute(position, i))
              .applyMatrix4(mesh.matrixWorld),
          )
      }
      return box
    }
    const rest = bounds()
    expect(rest.min.y, file).toBeCloseTo(0, 2)
    const mixer = new AnimationMixer(animal)
    for (const clip of breed.animations) {
      mixer.stopAllAction()
      mixer.clipAction(clip).reset().setLoop(LoopOnce, 1).play()
      for (let t = 0; t < clip.duration; t += 0.25) {
        mixer.update(t === 0 ? 0 : 0.25)
        expect(bounds().max.y, `${file} ${clip.name}`).toBeLessThan(1.3)
      }
    }
  }
})

it('bakes all four sets of painted parts with parcels resting on the nest', () => {
  const shadow = footprint()
  for (const team of TEAM_COLORS) {
    const gift = parcel(team)
    const { yard } = stable(team, shadow)
    for (const model of [gift, yard]) {
      model.traverse((mesh) => {
        if (!(mesh instanceof Mesh)) return
        const { position, normal, color } = mesh.geometry.attributes
        expect(position.array.every(Number.isFinite)).toBe(true)
        expect(normal.count).toBe(position.count)
        if (mesh.material.vertexColors) expect(color.count).toBe(position.count)
      })
    }
    const bounds = new Box3().setFromObject(gift)
    expect(bounds.min.y).toBeCloseTo(0)
    expect(bounds.max.y).toBeLessThan(1.3)
    const area = new Box3().setFromObject(yard)
    expect(Math.max(-area.min.x, -area.min.z, area.max.x, area.max.z)).toBeLessThan(3)
  }
})

it('keeps both the flush inlay and folded destination visible from above', () => {
  for (const shape of [star(4, 0.245, 0), star(5, 0.495, 0.17)]) {
    const normals = shape.getAttribute('normal')
    for (let i = 0; i < normals.count; i++) expect(normals.getY(i)).toBeGreaterThanOrEqual(0)
  }
})
