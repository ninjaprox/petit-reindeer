import { expect, it } from 'vitest'
import {
  AnimationMixer,
  Box3,
  Group,
  LoopOnce,
  Mesh,
  MeshStandardMaterial,
  type Material,
  SkinnedMesh,
  Vector3,
} from 'three'
import { TEAM_COLORS } from '@/game/theme'
import { Carving, furnish, modelLoader, parcel, reindeer, stable, star } from '@/scene/models'

const herd = import.meta.glob<string>('@/assets/reindeer/*.glb', {
  query: '?inline',
  import: 'default',
  eager: true,
})

it('ships breeds that stand on the cell, wear a tinted scarf and stay under 1.3 in every clip', async () => {
  const files = Object.entries(herd)
  expect(files.length).toBeGreaterThanOrEqual(4)
  for (const [file, data] of files) {
    const breed = await modelLoader.parseAsync(await (await fetch(data)).arrayBuffer(), '')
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

const stables = import.meta.glob<string>('@/assets/stables/*.glb', {
  query: '?inline',
  import: 'default',
  eager: true,
})
const kit = import.meta.glob<string>('@/assets/props.glb', {
  query: '?inline',
  import: 'default',
  eager: true,
})
const parse = async (data: string) =>
  modelLoader.parseAsync(await (await fetch(data)).arrayBuffer(), '')

it('ships stable variants that fit behind the nests, tint the team and switch their lights', async () => {
  const files = Object.entries(stables)
  expect(files.length).toBe(4)
  for (const [file, data] of files) {
    const variant = await parse(data)
    expect(variant.animations.map((clip) => clip.name).sort()).toEqual([
      'Doors_Close',
      'Doors_Open',
      'Idle_Smoke',
      'Welcome_Home',
    ])
    const window = new MeshStandardMaterial({ name: 'Window' })
    const building = stable(variant, TEAM_COLORS[0], window)
    const materials = building.getObjectsByProperty('isMesh', true).map((m) => (m as Mesh).material)
    expect(materials, file).toContain(window)
    expect(
      materials.some((m) => (m as MeshStandardMaterial).color.getHexString() === 'c24a56'),
    ).toBe(true)
    const area = new Box3().setFromObject(building)
    expect(area.min.y, file).toBeCloseTo(0, 2)
    expect(area.max.y, file).toBeLessThan(1.4)
    expect(Math.max(area.max.x, area.max.z), file).toBeLessThan(0.9)
  }
})

it('bakes the yard props inside the yard with live lantern light and parcels on the nest', async () => {
  const props = await parse(Object.values(kit)[0])
  const a = new Carving(),
    window = new MeshStandardMaterial({ name: 'Window' })
  const glow = furnish(a, props.scene, new Group(), TEAM_COLORS[1], window)
  expect(glow.children.length).toBeGreaterThan(0)
  const yard = a.mesh()
  const { position, normal, color } = yard.geometry.attributes
  expect(position.array.every(Number.isFinite)).toBe(true)
  expect(normal.count).toBe(position.count)
  expect(color.count).toBe(position.count)
  const area = new Box3().setFromObject(yard)
  expect(Math.max(-area.min.x, -area.min.z, area.max.x, area.max.z)).toBeLessThan(2.95)
  expect(area.min.y).toBeGreaterThan(-0.01)
  for (const team of TEAM_COLORS) {
    const bounds = new Box3().setFromObject(parcel(team))
    expect(bounds.min.y).toBeCloseTo(0)
    expect(bounds.max.y).toBeLessThan(1.3)
  }
})

it('keeps both the flush inlay and folded destination visible from above', () => {
  for (const shape of [star(4, 0.245, 0), star(5, 0.495, 0.17)]) {
    const normals = shape.getAttribute('normal')
    for (let i = 0; i < normals.count; i++) expect(normals.getY(i)).toBeGreaterThanOrEqual(0)
  }
})
