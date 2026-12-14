import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { PALETTE as P, TEAM_COLORS } from '@/game/theme'

/** Bake rigid painted parts into one draw, with flat normals across the cuts. */
export class Carving {
  private parts: THREE.BufferGeometry[] = []

  paint(color: string, part: THREE.BufferGeometry, x = 0, y = 0, z = 0) {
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

  mesh() {
    const geometry = mergeGeometries(this.parts)
    if (!geometry) throw new Error('Incompatible carving attributes')
    return new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    )
  }
}

/** Local +Z is forward, hoof soles are at zero. */
export function reindeer(team: string) {
  const a = new Carving()
  a.jewel(P.fur, 0, 0.39, -0.06, 0.26, 0.235, 0.35, -0.13)
  a.jewel(P.cream, 0, 0.42, 0.16, 0.21, 0.21, 0.17)
  a.jewel(P.cream, 0, 0.49, -0.365, 0.1, 0.085, 0.16, 0.8)
  for (const side of [-1, 1]) {
    for (const z of [-0.22, 0.135]) {
      a.paint(P.furShade, new THREE.CylinderGeometry(0.078, 0.043, 0.29, 6), side * 0.14, 0.205, z)
      a.paint(
        P.hoof,
        new THREE.CylinderGeometry(0.052, 0.071, 0.085, 6).scale(1, 1, 1.3),
        side * 0.14,
        0.0425,
        z + 0.012,
      )
    }
    // Swept beams with two open forks and contrasting ivory tips.
    const branch = (
      x: number,
      y: number,
      z: number,
      r: number,
      h: number,
      angle: number,
      color: string,
    ) => {
      a.paint(
        color,
        new THREE.CylinderGeometry(r * 0.55, r, h, 5).rotateX(-0.32).rotateZ(-side * angle),
        side * x,
        y,
        z,
      )
    }
    branch(0.185, 0.953, 0.156, 0.055, 0.265, 0.71, P.timberLight)
    branch(0.295, 1.083, 0.1, 0.052, 0.245, 0.54, P.antler)
    branch(0.205, 1.085, 0.125, 0.045, 0.197, -0.12, P.cream)
    branch(0.337, 1.058, 0.104, 0.043, 0.185, 1.02, P.cream)
    a.jewel(P.fur, side * 0.237, 0.84, 0.182, 0.082, 0.165, 0.068, 0, -side * 0.98)
    a.jewel(P.furShade, side * 0.246, 0.845, 0.218, 0.042, 0.115, 0.037, 0, -side * 0.98)
  }
  // Knit collar, knot and a double fold over the shoulder, visible from behind.
  a.paint(P.furShade, new THREE.CylinderGeometry(0.25, 0.242, 0.06, 9), 0, 0.493, 0.157)
  a.paint(team, new THREE.CylinderGeometry(0.225, 0.261, 0.169, 9).rotateZ(0.11), 0, 0.578, 0.16)
  a.jewel(team, -0.21, 0.598, 0.075, 0.104, 0.107, 0.11)
  a.paint(
    team,
    new THREE.BoxGeometry(0.165, 0.075, 0.39).rotateY(0.15).rotateZ(0.55),
    -0.17,
    0.56,
    -0.115,
  )
  a.paint(
    team,
    new THREE.BoxGeometry(0.155, 0.066, 0.18).rotateX(-0.2).rotateY(-0.3),
    -0.08,
    0.603,
    -0.127,
  )
  a.jewel(P.fur, 0, 0.766, 0.237, 0.24, 0.228, 0.221, -0.18)
  a.jewel(P.cream, 0, 0.707, 0.402, 0.169, 0.113, 0.15, -0.22)
  a.jewel(P.nose, 0, 0.76, 0.518, 0.087, 0.074, 0.074)
  for (const side of [-1, 1]) {
    a.jewel(P.hoof, 0.139 * side, 0.811, 0.381, 0.045, 0.058, 0.041)
    a.jewel(P.snow, 0.144 * side, 0.83, 0.411, 0.014, 0.016, 0.013)
  }
  return a.mesh()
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

export function stable(team: string, shadow: ReturnType<typeof footprint>) {
  const a = new Carving()
  const windows = new THREE.Group()
  const yard = new THREE.Group()
  const contact = (x: number, z: number, w: number, d: number) => {
    const patch = shadow.clone()
    patch.scale.set(w, 1, d)
    patch.position.set(x, 0.006, z)
    yard.add(patch)
  }
  // Both gable ends face the player at different points in the orbit.
  const rear = -2.36
  a.box(P.timber, 0, 0.34, rear, 1.42, 0.68, 0.74)
  a.paint(
    team,
    new THREE.CylinderGeometry(0.385, 0.385, 0.74, 3).rotateX(-Math.PI / 2).scale(2, 1, 1),
    0,
    0.725,
    rear,
  )
  const pane = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.235, 0.03),
    new THREE.MeshBasicMaterial({ color: P.windowLight }),
  )
  for (const s of [-1, 1]) {
    const face = rear + s * 0.38
    a.box(P.hoof, 0, 0.295, face, 0.6, 0.59, 0.06)
    a.box(team, 0, 0.27, face + s * 0.04, 0.49, 0.54, 0.04)
    for (const r of [-1, 1]) {
      a.box(P.timberLight, 0.665 * r, 0.35, face, 0.105, 0.7, 0.08)
      a.box(P.cream, 0, 0.27, face + s * 0.07, 0.044, 0.64, 0.03, r * 0.72)
      const light = pane.clone()
      light.position.set(r * 0.468, 0.38, face + s * 0.028)
      windows.add(light)
      a.box(P.timberLight, r * 0.468, 0.38, face + s * 0.049, 0.025, 0.26, 0.025)
      a.box(P.timberLight, r * 0.468, 0.38, face + s * 0.049, 0.24, 0.024, 0.025)
    }
    a.box(P.timberLight, 0, 0.637, face, 1.47, 0.075, 0.08)
    a.box(P.timber, s * 0.411, 0.817, rear, 1.015, 0.115, 0.99, -s * 0.51)
    a.box(P.snow, s * 0.407, 0.908, rear, 1.04, 0.129, 1.04, -s * 0.51)
    a.jewel(P.snow, s * 0.823, 0.685, rear + s * 0.18, 0.104, 0.081, 0.23)
    a.box(P.timberLight, s * 0.717, 0.335, rear, 0.05, 0.092, 0.73)
    a.jewel(P.snow, s * 0.755, 0.064, rear + 0.3, 0.32, 0.14, 0.305)
  }
  a.box(P.timber, 0.485, 1, rear - 0.12, 0.18, 0.44, 0.18)
  a.box(P.snow, 0.485, 1.23, rear - 0.12, 0.228, 0.083, 0.228)
  contact(0, rear + 0.19, 2.53, 1.62)
  for (const [x, z, h] of [
    [-2.18, -2.12, 1.16],
    [-1.55, -2.34, 0.79],
    [2.22, 2.18, 0.96],
    [1.66, 2.36, 0.64],
  ]) {
    contact(x, z, 1.1 * h, 1.1 * h)
    for (let i = 0; i < 3; i++) {
      const width = h * (0.37 - 0.065 * i)
      const y = h * (0.27 + i * 0.238)
      a.paint(i === 0 ? P.pineLight : P.fir, new THREE.ConeGeometry(width, h * 0.48, 7), x, y, z)
      a.paint(
        P.snow,
        new THREE.ConeGeometry(width * 0.85, h * 0.405, 7).rotateZ(0.105 * (1 - i)),
        x,
        y + h * 0.081,
        z,
      )
    }
  }
  for (const s of [-1, 1]) {
    const x = 2.57 * s
    for (const z of [-0.85, 0, 0.85]) {
      a.box(P.timber, x, 0.175, z, 0.13, 0.35, 0.13)
      a.box(P.snow, x, 0.36, z, 0.17, 0.07, 0.17)
    }
    a.box(P.timberLight, x, 0.205, 0, 0.078, 0.12, 1.8)
    a.box(P.snow, x, 0.29, 0, 0.1, 0.05, 1.78)
    a.jewel(P.snow, x, 0.015, -0.68, 0.24, 0.108, 0.62)
    a.jewel(P.snow, x - 0.08 * s, 0.015, -0.19, 0.255, 0.082, 0.39)
    a.jewel(P.snow, x, 0.015, 1.79, 0.19, 0.121, 0.54)
  }
  yard.scale.y = 0.88
  yard.add(a.mesh(), windows)
  return { yard, windows }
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
