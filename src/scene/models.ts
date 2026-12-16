import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { PALETTE as P, TEAM_COLORS } from '@/game/theme'

/** Bake rigid painted parts into one draw, with flat normals across the cuts. */
export class Carving {
  private parts: THREE.BufferGeometry[] = []

  paint(color: THREE.ColorRepresentation, part: THREE.BufferGeometry, x = 0, y = 0, z = 0) {
    const geometry = part.index ? part.toNonIndexed() : part
    geometry.deleteAttribute('uv')
    geometry.translate(x, y, z)
    geometry.computeVertexNormals()
    const tint = new THREE.Color(color)
    const colors = new Float32Array(geometry.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.parts.push(geometry)
  }

  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0) {
    this.paint(color, new THREE.BoxGeometry(w, h, d).rotateZ(roll), x, y, z)
  }

  jewel(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    pitch = 0,
    roll = 0,
  ) {
    this.paint(
      color,
      new THREE.DodecahedronGeometry(1).scale(w, h, d).rotateX(pitch).rotateZ(roll),
      x,
      y,
      z,
    )
  }

  /** Bake a loaded mesh at its world transform; quantized glTF positions become floats. */
  bake(mesh: THREE.Mesh, color: THREE.Color) {
    const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
    const position = source.getAttribute('position')
    const floats = new Float32Array(position.count * 3)
    for (let i = 0; i < floats.length; i++)
      floats[i] = position.getComponent(Math.floor(i / 3), i % 3)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(floats, 3))
    this.paint(color, geometry.applyMatrix4(mesh.matrixWorld))
  }

  mesh() {
    const geometry = mergeGeometries(this.parts)
    if (!geometry) throw new Error('Incompatible carving attributes')
    return new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    )
  }
}

/** Reindeer, stables and props are meshopt glTF with white `Team` materials to tint. */
export const modelLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

/** Local +Z is forward, hoof soles are at zero. */
export function reindeer(breed: GLTF, team: string) {
  const animal = clone(breed.scene)
  const body: THREE.Mesh[] = []
  animal.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return
    if (part.material.name === 'Team') {
      part.material = part.material.clone()
      part.material.color.set(team)
    }
    body.push(part)
  })
  return { animal, body }
}

export function parcel(team: string) {
  const a = new Carving()
  const ribbon = team === TEAM_COLORS[2] ? P.cream : P.goldLight
  a.box(team, 0, 0.18, 0, 0.42, 0.36, 0.42)
  a.box(team, 0, 0.36, 0, 0.46, 0.09, 0.46)
  a.box(ribbon, 0, 0.21, 0, 0.47, 0.42, 0.075)
  a.box(ribbon, 0, 0.21, 0, 0.075, 0.42, 0.47)
  for (const s of [-1, 1]) {
    a.paint(
      P.gold,
      new THREE.TorusGeometry(0.075, 0.024, 5, 9).scale(1, 0.68, 1).rotateZ(s * 0.55),
      s * 0.079,
      0.48,
      0,
    )
  }
  return a.mesh()
}

/** Feathered vertex alpha, shared by every footprint without a texture or shadow pass. */
export function footprint() {
  const disk = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2)
  const colors = new Float32Array(disk.getAttribute('position').count * 4).fill(1)
  for (let i = 7; i < colors.length; i += 4) colors[i] = 0
  disk.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  return new THREE.Mesh(
    disk,
    new THREE.MeshBasicMaterial({
      color: P.night,
      vertexColors: true,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    }),
  )
}

type Place = [name: string, x: number, z: number, turn?: number]
/** A yard in yard space: -z and +x back onto the board edges, -x and +z face the track. */
export interface YardLayout {
  stable: [x: number, z: number, turn?: number]
  nests: [x: number, z: number][]
  props: Place[]
}
const Q = Math.PI / 4
/** A fence run along z at `x`, from `z0` in whole cells, closed with a post. */
const fenceZ = (x: number, z0: number, cells: number, gate = -1): Place[] => [
  ...Array.from({ length: cells }, (_, i): Place => [
    i === gate ? 'fence_gate' : 'fence_straight',
    x,
    z0 + 0.5 + i,
    -2 * Q,
  ]),
  ['fence_post', x, z0 + cells],
]
/** A fence run along x at `z`, from `x0` in whole cells, closed with a post. */
const fenceX = (z: number, x0: number, cells: number, gate = -1): Place[] => [
  ...Array.from({ length: cells }, (_, i): Place => [
    i === gate ? 'fence_gate' : 'fence_straight',
    x0 + 0.5 + i,
    z,
  ]),
  ['fence_post', x0 + cells, z],
]

/** Four arrangements, dealt one per seat by the room code. */
export const YARDS: YardLayout[] = [
  // Courtyard: the stable at the back, four nests in a square, fenced sides.
  {
    stable: [0, -2.36],
    nests: [
      [-1.25, -0.6],
      [1.25, -0.6],
      [-1.25, 1.5],
      [1.25, 1.5],
    ],
    props: [
      ['fir_tall', -2.12, -2.08],
      ['fir_small', -1.42, -2.5, 1],
      ['fir_medium', 2.12, -2.12, 2],
      ['snow_mound_small', 1.45, -2.52],
      ['log_pile', -1.32, -1.58, 0.2],
      ['lantern', 1.22, -1.6, Math.PI],
      ['trough', 0, -0.6],
      ...fenceZ(-2.55, -1.25, 3),
      ...fenceZ(2.55, -1.25, 3, 1),
      ['signpost', -2.18, 2.28, 0.5],
      ['snow_mound_small', 0, 2.36, 0.4],
      ['hay_bale', 1.92, 2.3, 0.2],
      ['rock_small', 2.36, 1.98],
    ],
  },
  // Corner barn: the stable turned out of the board corner, nests in a ring round a well.
  {
    stable: [1.62, -1.62, -Q],
    nests: [
      [-1.8, -1.8],
      [-1.85, 0.25],
      [-0.4, 1.8],
      [1.8, 1.8],
    ],
    props: [
      ['well', 0, 0, Q],
      ['fir_tall', 2.2, 0.4],
      ['fir_small', 0.25, -2.25, 2],
      ['fir_medium', -2.15, 2.15, 1],
      ['log_pile', -0.55, -2.2, -0.3],
      ['lantern', 0.95, 0.1, -Q],
      ['hay_bale', 0.75, 1.0, 0.5],
      ['rock_large', -0.9, -0.75, 1],
      ['snow_mound_small', 1.0, 2.35],
      ['rock_small', -2.4, -0.85],
    ],
  },
  // Side shed: the stable along the track side, nests in two columns, fenced front and back.
  {
    stable: [-2.08, 0, 2 * Q],
    nests: [
      [-0.35, -1.3],
      [1.75, -1.3],
      [-0.35, 1.3],
      [1.75, 1.3],
    ],
    props: [
      ['trough', 0.7, 0, 2 * Q],
      ...fenceX(-2.55, -1, 3),
      ...fenceX(2.55, -1, 3, 1),
      ['fir_tall', -2.1, -2.05],
      ['fir_medium', -2.15, 2.1, 1],
      ['fir_small', 2.25, -2.2],
      ['lantern', -1.3, 1.3, Math.PI],
      ['log_pile', -1.2, -1.95, 0.1],
      ['hay_bale', 0.7, -1.6],
      ['signpost', 0.75, 1.75, -0.3],
      ['rock_small', 2.35, 0],
    ],
  },
  // Paddock: the stable in the back corner, nests in a diamond round a trough, a fenced edge.
  {
    stable: [1.35, -2.15],
    nests: [
      [-0.2, -0.6],
      [-1.65, 0.65],
      [1.25, 0.65],
      [-0.2, 1.85],
    ],
    props: [
      ['trough', 0, 0.65, 2 * Q],
      ...fenceZ(2.55, -1.25, 3, 1),
      ['well', -1.7, -1.75, 0.3],
      ['fir_tall', -0.35, -2.2],
      ['fir_medium', 2.1, 2.15, 2],
      ['fir_small', -2.2, 2.2],
      ['lantern', 0.15, -1.45],
      ['rock_large', 2.1, -0.7, 0.6],
      ['signpost', -2.25, -0.5],
      ['snow_mound_small', 0.85, 2.3],
    ],
  },
]

/** Clone a layout's props from the kit into `yard`, in yard space. */
export function arrange(
  kit: THREE.Object3D,
  layout: YardLayout,
  yard: THREE.Object3D = new THREE.Group(),
) {
  for (const [name, x, z, turn = 0] of layout.props) {
    const prop = kit.getObjectByName(name)
    if (!prop) throw new Error(`Missing prop ${name}`)
    // A holder keeps the node's own transform, which dequantizes meshopt positions.
    const copy = new THREE.Group().add(prop.clone())
    copy.name = name
    copy.position.set(x, 0, z)
    copy.rotation.set(0, turn, 0)
    yard.add(copy)
  }
  return yard
}

/**
 * Bake a yard's props, with `yard` placed in board space, into `a` and tint `Team`. Lit
 * `Window` panes stay live meshes on `window`; both come back in board space, with the
 * footprints of the tall props for contact shadows.
 */
export function furnish(
  a: Carving,
  kit: THREE.Object3D,
  layout: YardLayout,
  yard: THREE.Object3D,
  team: string,
  window: THREE.Material,
) {
  const glow = new THREE.Group()
  arrange(kit, layout, yard)
  yard.updateMatrixWorld(true)
  const panes: THREE.Mesh[] = []
  yard.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return
    const { name, color } = mesh.material as THREE.MeshStandardMaterial
    if (name === 'Window') panes.push(mesh)
    else a.bake(mesh, name === 'Team' ? new THREE.Color(team) : color)
  })
  for (const pane of panes) {
    pane.material = window
    glow.attach(pane)
  }
  const tall = yard.children
    .filter((prop) => /^(fir|well)/.test(prop.name))
    .map((prop) => new THREE.Box3().setFromObject(prop))
  yard.clear()
  return { glow, tall }
}

/** A stable variant with its own rig, a team tint and the seat's shared `Window` light. */
export function stable(variant: GLTF, team: string, window: THREE.Material) {
  const building = clone(variant.scene)
  building.animations = variant.animations
  building.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return
    // Skinned smoke can drift outside the rest bounds.
    part.frustumCulled = false
    const material = part.material as THREE.MeshStandardMaterial
    if (material.name === 'Team') {
      part.material = material.clone()
      part.material.color.set(team)
    } else if (material.name === 'Window') part.material = window
  })
  return building
}

/** Alternating ridges on a folded five-point star, or a flush four-point inlay. */
export function star(points: number, radius: number, rise: number) {
  const vertices: number[] = []
  const tip = (i: number) => {
    const angle = (i * Math.PI) / points + ((points === 5 ? 3 : 1) * Math.PI) / 4
    const r = i % 2 ? radius * 0.445 : radius
    return [Math.sin(angle) * r, i % 2 ? 0 : rise * 0.28, Math.cos(angle) * r]
  }
  for (let i = 0; i < 2 * points; i++) {
    const a = tip(i),
      b = tip(i + 1)
    vertices.push(0, rise, 0, ...a, ...b)
    if (rise)
      vertices.push(...b, ...a, a[0], -0.015, a[2], ...b, a[0], -0.015, a[2], b[0], -0.015, b[2])
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.computeVertexNormals()
  return geometry
}

export function tabGeometry() {
  const shape = new THREE.Shape()
  shape
    .moveTo(-0.32, 0.23)
    .lineTo(0, 0.16)
    .lineTo(0.32, 0.23)
    .lineTo(0.32, -0.015)
    .lineTo(0, -0.27)
    .lineTo(-0.32, -0.015)
  return new THREE.ShapeGeometry(shape)
}

export function tab(geometry: THREE.ShapeGeometry) {
  const back = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: P.night }))
  const edge = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: P.cream }))
  edge.scale.setScalar(0.79)
  edge.position.z = 0.006
  const face = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: P.gold }))
  face.scale.set(0.78, 0.68, 1)
  face.position.set(0, -0.023, 0.012)
  back.add(edge, face)
  return { marker: back, face }
}
