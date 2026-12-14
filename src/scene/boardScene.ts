import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import {
  BASE_ORIGIN,
  CENTER,
  FINISH,
  RING,
  RING_STEPS,
  SAFE_RING_INDEX,
  START_RING,
  seatPath,
  stableSpots,
  type Cell,
} from '@/game/board'
import { STABLE, cellKey, legalMoves, type GameState } from '@/game/engine'
import { PALETTE, TEAM_COLORS } from '@/game/theme'

const BOARD_CENTER = 7
const STEP_BASE = 0.2
const STEP_RISE = 0.06
const STAGE_TOP = 0.56

/** Top of the i-th home-lane stair block (i = 0 nearest the ring). */
function stepTop(index: number): number {
  return STEP_BASE + index * STEP_RISE
}

function toWorld(cell: Cell): THREE.Vector3 {
  return new THREE.Vector3(cell.x - BOARD_CENTER, 0, cell.y - BOARD_CENTER)
}

interface PieceView {
  group: THREE.Group
  marker: THREE.Mesh
  seat: number
  piece: number
  to: THREE.Vector3
  base: THREE.Vector3
  facing: number
  facingTarget: number
  landFacing: number
  curve: THREE.CubicBezierCurve3 | null
  duration: number
  elapsed: number
  moving: boolean
  scale: number
  targetScale: number
  finished: boolean
  flying: boolean
  flightT: number
  flightFrom: THREE.Vector3
}

interface GiftView {
  group: THREE.Group
  seat: number
  piece: number
  baseY: number
  shown: boolean
  delay: number
  t: number
}

interface StackItem {
  seat: number
  piece: number
  base: THREE.Vector3
  next: THREE.Vector3
  y: number
  scale: number
}

export class BoardScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.OrthographicCamera
  private controls: OrbitControls
  private board = new THREE.Group()
  private piecesGroup = new THREE.Group()
  private pieces: PieceView[] = []
  private gifts: GiftView[] = []
  private initialized = false
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2()
  private onPiece: (piece: number) => void
  private container: HTMLElement
  private frame = 0
  private rotationTarget = 0
  private clock = new THREE.Clock()
  private resizeObserver: ResizeObserver
  private movable = new Set<number>()
  private disposed = false
  private pointerStart: { x: number; y: number } | null = null

  constructor(container: HTMLElement, onPiece: (piece: number) => void) {
    this.container = container
    this.onPiece = onPiece
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    container.appendChild(this.renderer.domElement)
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.touchAction = 'none'

    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200)
    const dir = new THREE.Vector3(1, 1.05, 1).normalize()
    this.camera.position.copy(dir.multiplyScalar(50))
    this.camera.lookAt(0, 0, 0)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.target.set(0, 0.2, 0)
    this.controls.enablePan = false
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.minPolarAngle = 0.45
    this.controls.maxPolarAngle = 1.15
    this.controls.minZoom = 0.75
    this.controls.maxZoom = 2.6
    this.controls.zoomSpeed = 0.7

    this.scene.add(this.board)
    this.board.add(this.piecesGroup)

    this.buildLights()
    this.buildBoard()
    this.buildPieces()

    this.renderer.domElement.addEventListener('pointerdown', this.handleDown)
    this.renderer.domElement.addEventListener('pointerup', this.handleUp)
    this.renderer.domElement.addEventListener('pointermove', this.handleMove)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
    this.loop()
  }

  private buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xcfe4d6, 0x081712, 1.1))
    const key = new THREE.DirectionalLight(0xfff1d6, 2.1)
    key.position.set(9, 16, 7)
    this.scene.add(key)
    const rim = new THREE.DirectionalLight(0x9fc6d4, 0.7)
    rim.position.set(-10, 8, -9)
    this.scene.add(rim)
  }

  private snowMaterial = new THREE.MeshStandardMaterial({
    color: PALETTE.snow,
    roughness: 0.85,
  })

  private buildBoard() {
    const base = new THREE.Mesh(
      new RoundedBoxGeometry(15.9, 0.8, 15.9, 4, 0.3),
      new THREE.MeshStandardMaterial({ color: PALETTE.pine, roughness: 0.85 }),
    )
    base.position.y = -0.4
    this.board.add(base)

    const tray = new THREE.Mesh(
      new RoundedBoxGeometry(16.3, 0.22, 16.3, 4, 0.35),
      new THREE.MeshStandardMaterial({ color: PALETTE.gold, roughness: 0.5, metalness: 0.15 }),
    )
    tray.position.y = -0.82
    this.board.add(tray)

    const felt = new THREE.Mesh(
      new RoundedBoxGeometry(15.2, 0.14, 15.2, 3, 0.2),
      new THREE.MeshStandardMaterial({ color: PALETTE.pineLight, roughness: 0.95 }),
    )
    felt.position.y = -0.02
    this.board.add(felt)

    const tileGeometry = new RoundedBoxGeometry(0.88, 0.12, 0.88, 2, 0.07)
    const ringMaterial = this.snowMaterial
    RING.forEach((cell, index) => {
      const isStart = START_RING.includes(index)
      const seat = START_RING.indexOf(index)
      const material = isStart
        ? new THREE.MeshStandardMaterial({ color: TEAM_COLORS[seat], roughness: 0.7 })
        : ringMaterial
      const tile = new THREE.Mesh(tileGeometry, material)
      tile.position.copy(toWorld(cell)).setY(0.09)
      this.board.add(tile)
      if (SAFE_RING_INDEX.has(index) && !isStart) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.22, 0.035, 8, 24),
          new THREE.MeshStandardMaterial({ color: PALETTE.gold, roughness: 0.4, metalness: 0.3 }),
        )
        ring.rotation.x = -Math.PI / 2
        ring.position.copy(tile.position).setY(0.17)
        this.board.add(ring)
      }
    })

    for (let seat = 0; seat < 4; seat++) {
      const lane = seatPath(seat).slice(-7, -1)
      const material = new THREE.MeshStandardMaterial({
        color: TEAM_COLORS[seat],
        roughness: 0.75,
      })
      lane.forEach((cell, index) => {
        const top = stepTop(index)
        const height = top - 0.05
        const step = new THREE.Mesh(new RoundedBoxGeometry(0.88, height, 0.88, 2, 0.05), material)
        step.position.copy(toWorld(cell)).setY(0.05 + height / 2)
        this.board.add(step)
      })
      this.buildStable(seat)
    }

    this.buildCenter()
  }

  private buildStable(seat: number) {
    const origin = BASE_ORIGIN[seat]
    const center = toWorld({ x: origin.x + 3, y: origin.y + 3 })
    const platform = new THREE.Mesh(
      new RoundedBoxGeometry(5.7, 0.2, 5.7, 3, 0.5),
      new THREE.MeshStandardMaterial({ color: TEAM_COLORS[seat], roughness: 0.8 }),
    )
    platform.position.copy(center).setY(0.11)
    this.board.add(platform)

    const inset = new THREE.Mesh(
      new RoundedBoxGeometry(4.7, 0.12, 4.7, 3, 0.35),
      new THREE.MeshStandardMaterial({ color: PALETTE.pine, roughness: 0.95 }),
    )
    inset.position.copy(center).setY(0.24)
    this.board.add(inset)

    for (const spot of stableSpots(seat)) {
      const nest = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.58, 0.1, 24),
        this.snowMaterial,
      )
      nest.position.copy(toWorld(spot)).setY(0.32)
      this.board.add(nest)
    }
  }

  private buildCenter() {
    const center = toWorld(CENTER)
    const stone = new THREE.MeshStandardMaterial({ color: PALETTE.snow, roughness: 0.85 })
    const gold = new THREE.MeshStandardMaterial({
      color: PALETTE.gold,
      roughness: 0.35,
      metalness: 0.35,
    })

    // Central platform, sized to clear the four ring corner cells.
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, STAGE_TOP - 0.15, 36),
      stone,
    )
    platform.position.copy(center).setY(0.15 + (STAGE_TOP - 0.15) / 2)
    this.board.add(platform)

    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.022, 8, 40), gold)
    trim.rotation.x = -Math.PI / 2
    trim.position.copy(center).setY(STAGE_TOP)
    this.board.add(trim)

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 28), stone)
    plinth.position.copy(center).setY(STAGE_TOP + 0.03)
    this.board.add(plinth)

    const star = new THREE.Mesh(makeStarGeometry(0.34, 0.15, 0.06), gold)
    star.rotation.x = -Math.PI / 2
    star.position.copy(center).setY(STAGE_TOP + 0.06)
    this.board.add(star)
  }

  private buildPieces() {
    for (let seat = 0; seat < 4; seat++) {
      for (let piece = 0; piece < 4; piece++) {
        const group = makeReindeer(TEAM_COLORS[seat])
        group.userData = { seat, piece }
        const marker = new THREE.Mesh(
          makeStarGeometry(0.3, 0.13, 0.06),
          new THREE.MeshStandardMaterial({
            color: PALETTE.gold,
            emissive: 0x6b4a12,
            roughness: 0.35,
            metalness: 0.4,
          }),
        )
        marker.rotation.x = -Math.PI / 2
        marker.position.y = 0.95
        marker.visible = false
        group.add(marker)
        const home = toWorld(stableSpots(seat)[piece])
        group.position.copy(home).setY(0.37)
        const entry = toWorld(seatPath(seat)[0])
        const facing = Math.atan2(entry.x - home.x, entry.z - home.z)
        group.rotation.y = facing
        this.piecesGroup.add(group)
        this.pieces.push({
          group,
          marker,
          seat,
          piece,
          to: group.position.clone(),
          base: home.clone(),
          facing,
          facingTarget: facing,
          landFacing: facing,
          curve: null,
          duration: 0,
          elapsed: 0,
          moving: false,
          scale: 1.12,
          targetScale: 1.12,
          finished: false,
          flying: false,
          flightT: 0,
          flightFrom: new THREE.Vector3(),
        })
      }
    }
    this.buildGifts()
  }

  private buildGifts() {
    for (let seat = 0; seat < 4; seat++) {
      const team = new THREE.MeshStandardMaterial({ color: TEAM_COLORS[seat], roughness: 0.6 })
      const ribbon = new THREE.MeshStandardMaterial({
        color: PALETTE.gold,
        roughness: 0.35,
        metalness: 0.3,
      })
      stableSpots(seat).forEach((spot, piece) => {
        const group = new THREE.Group()
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.26), team)
        group.add(box)
        const bandA = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.23, 0.055), ribbon)
        group.add(bandA)
        const bandB = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.23, 0.275), ribbon)
        group.add(bandB)
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.02, 6, 12), ribbon)
        bow.position.y = 0.13
        bow.rotation.x = Math.PI / 2
        group.add(bow)
        const baseY = 0.48
        group.position.copy(toWorld(spot)).setY(baseY)
        group.visible = false
        this.board.add(group)
        this.gifts.push({ group, seat, piece, baseY, shown: false, delay: 0, t: 0 })
      })
    }
  }

  setState(state: GameState, mySeat: number | null) {
    this.movable.clear()
    if (mySeat !== null && state.current === mySeat && state.phase === 'move') {
      for (const move of legalMoves(state)) this.movable.add(move.piece)
    }

    const animate = this.initialized
    this.initialized = true
    const stacks = new Map<string, StackItem[]>()
    for (const view of this.pieces) if (!view.flying) view.group.visible = false
    for (let seat = 0; seat < state.players.length; seat++) {
      for (let piece = 0; piece < 4; piece++) {
        const pos = state.players[seat].pieces[piece]
        const view = this.pieces.find((p) => p.seat === seat && p.piece === piece)
        const gift = this.gifts.find((g) => g.seat === seat && g.piece === piece)
        if (pos === FINISH && view && gift) {
          if (!view.finished) {
            view.finished = true
            gift.shown = true
            gift.t = 0
            gift.delay = animate ? 0.45 : 0
            if (animate) {
              view.flying = true
              view.flightT = 0
              view.flightFrom.copy(view.group.position)
              view.group.visible = true
            }
          }
          continue
        }
        if (view?.finished) {
          // Back to the stable (rematch): snap home, no cross-board flight.
          view.finished = false
          view.flying = false
          view.group.position.copy(toWorld(stableSpots(seat)[piece])).setY(0.37)
          view.to.copy(view.group.position)
          view.moving = false
          view.curve = null
          view.scale = 1.12
          view.group.scale.setScalar(1.12)
          view.group.visible = false
        }
        if (gift) {
          gift.shown = false
          gift.group.visible = false
        }
        let key: string
        let base: THREE.Vector3
        let next: THREE.Vector3
        let y = 0.16
        let scale = 1.12
        if (pos === STABLE) {
          key = `stable-${seat}-${piece}`
          base = toWorld(stableSpots(seat)[piece])
          next = toWorld(seatPath(seat)[0])
          y = 0.37
        } else {
          key = cellKey(seat, pos)
          base = toWorld(seatPath(seat)[pos])
          next = toWorld(seatPath(seat)[pos + 1])
          const lane = pos - RING_STEPS
          if (lane >= 0) y = stepTop(lane) + 0.01
        }
        const item = stacks.get(key) ?? []
        item.push({ seat, piece, base, next, y, scale })
        stacks.set(key, item)
      }
    }

    for (const items of stacks.values()) {
      items.forEach((item, index) => {
        const view = this.pieces.find((p) => p.seat === item.seat && p.piece === item.piece)
        if (!view) return
        view.group.visible = true
        const target = item.base.clone().setY(item.y)
        if (items.length > 1) {
          const angle = (index / items.length) * Math.PI * 2
          target.x += Math.cos(angle) * 0.17
          target.z += Math.sin(angle) * 0.17
        }
        view.targetScale = item.scale * (items.length > 1 ? 0.8 : 1)
        const dx = item.base.x - view.base.x
        const dz = item.base.z - view.base.z
        if (dx * dx + dz * dz > 0.01) {
          // Face where the reindeer goes next once it lands.
          view.landFacing = Math.atan2(item.next.x - item.base.x, item.next.z - item.base.z)
          view.base.copy(item.base)
        }
        if (!target.equals(view.to)) {
          view.to = target
          if (animate) {
            view.curve = flightCurve(view.group.position, target)
            view.duration = THREE.MathUtils.clamp(
              0.28 + view.group.position.distanceTo(target) * 0.06,
              0.32,
              0.85,
            )
            view.elapsed = 0
            view.moving = true
          } else {
            view.group.position.copy(target)
            view.moving = false
          }
        }
      })
    }

    const seat = mySeat ?? state.current
    const origin = BASE_ORIGIN[seat]
    const base = toWorld({ x: origin.x + 3, y: origin.y + 3 })
    this.rotationTarget = Math.PI / 4 - Math.atan2(base.x, base.z)

    for (const view of this.pieces) {
      view.marker.visible = this.movable.has(view.piece) && view.seat === mySeat
    }
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container
    if (!width || !height) return
    this.renderer.setSize(width, height, false)
    const aspect = width / height
    const span = 22.5
    let viewWidth: number
    let viewHeight: number
    if (aspect >= 1) {
      viewHeight = Math.max(15, span / aspect)
      viewWidth = viewHeight * aspect
    } else {
      viewWidth = span
      viewHeight = span / aspect
    }
    this.camera.left = -viewWidth / 2
    this.camera.right = viewWidth / 2
    this.camera.top = viewHeight / 2
    this.camera.bottom = -viewHeight / 2
    this.camera.updateProjectionMatrix()
  }

  private handleDown = (event: PointerEvent) => {
    this.pointerStart = { x: event.clientX, y: event.clientY }
  }

  private handleMove = (event: PointerEvent) => {
    const hit = this.pick(event)
    this.renderer.domElement.style.cursor =
      hit !== null && this.movable.has(hit) ? 'pointer' : 'grab'
  }

  private handleUp = (event: PointerEvent) => {
    if (!this.pointerStart) return
    const dx = event.clientX - this.pointerStart.x
    const dy = event.clientY - this.pointerStart.y
    this.pointerStart = null
    if (Math.hypot(dx, dy) > 8) return
    const hit = this.pick(event)
    if (hit !== null && this.movable.has(hit)) this.onPiece(hit)
  }

  private pick(event: PointerEvent): number | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hits = this.raycaster.intersectObjects(this.piecesGroup.children, true)
    for (const hit of hits) {
      let object: THREE.Object3D | null = hit.object
      while (object) {
        if (object.userData && object.userData.seat !== undefined) {
          return object.userData.piece as number
        }
        object = object.parent
      }
    }
    return null
  }

  private loop = () => {
    if (this.disposed) return
    this.frame = requestAnimationFrame(this.loop)
    const delta = Math.min(this.clock.getDelta(), 0.05)
    this.controls.update()

    const spin = shortestAngle(this.board.rotation.y, this.rotationTarget)
    this.board.rotation.y += spin * Math.min(1, delta * 4.5)

    const stage = toWorld(CENTER).setY(STAGE_TOP + 0.35)
    for (const view of this.pieces) {
      if (view.flying) {
        view.flightT = Math.min(1, view.flightT + delta * 1.05)
        const t = view.flightT
        view.group.position.lerpVectors(view.flightFrom, stage, easeInOut(t))
        view.group.position.y += Math.sin(Math.PI * t) * 0.9
        view.group.rotation.y += delta * 9
        view.group.scale.setScalar(1.12 * (1 - t * 0.88))
        if (t >= 1) {
          view.flying = false
          view.group.visible = false
        }
        continue
      }
      if (view.moving && view.curve) {
        view.elapsed += delta
        const t = Math.min(1, view.elapsed / view.duration)
        const eased = easeInOut(t)
        view.group.position.copy(view.curve.getPoint(eased))
        const tangent = view.curve.getTangent(eased)
        if (tangent.lengthSq() > 0.0001) {
          view.facingTarget = Math.atan2(tangent.x, tangent.z)
        }
        if (t >= 1) {
          view.moving = false
          view.group.position.copy(view.to)
          view.facingTarget = view.landFacing
        }
      }
      view.scale += (view.targetScale - view.scale) * Math.min(1, delta * 8)
      view.group.scale.setScalar(view.scale)
      const turn = shortestAngle(view.facing, view.facingTarget)
      view.facing += turn * Math.min(1, delta * 10)
      view.group.rotation.y = view.facing
      if (view.marker.visible) {
        const time = this.clock.elapsedTime
        view.marker.position.y = 0.95 + Math.sin(time * 3) * 0.06
        view.marker.rotation.z = time * 0.8
        view.marker.scale.setScalar(1 + Math.sin(time * 4) * 0.08)
      }
    }

    for (const gift of this.gifts) {
      if (!gift.shown) continue
      gift.group.visible = true
      if (gift.delay > 0) {
        gift.delay -= delta
        gift.group.position.y = gift.baseY + 1.4
        continue
      }
      gift.t = Math.min(1, gift.t + delta * 2.2)
      const drop = easeOutBounce(gift.t)
      gift.group.position.y = gift.baseY + (1 - drop) * 1.4
      gift.group.scale.setScalar(0.7 + 0.3 * Math.min(1, gift.t * 3))
      gift.group.rotation.y = (1 - gift.t) * Math.PI
    }

    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.renderer.domElement.removeEventListener('pointerdown', this.handleDown)
    this.renderer.domElement.removeEventListener('pointerup', this.handleUp)
    this.renderer.domElement.removeEventListener('pointermove', this.handleMove)
    this.controls.dispose()
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        materials.forEach((material) => material.dispose())
      }
    })
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}

function makeReindeer(color: string): THREE.Group {
  const group = new THREE.Group()
  const fur = new THREE.MeshStandardMaterial({ color: 0x714a33, roughness: 0.85 })
  const cream = new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.7 })
  const team = new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x1e1512, roughness: 0.5 })
  const red = new THREE.MeshStandardMaterial({
    color: 0xd8433c,
    roughness: 0.4,
    emissive: 0x4a0f0c,
  })

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 14), fur)
  body.scale.set(1, 0.85, 1.25)
  body.position.y = 0.27
  group.add(body)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), fur)
  head.position.set(0, 0.49, 0.25)
  group.add(head)

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), cream)
  muzzle.position.set(0, 0.44, 0.37)
  muzzle.scale.set(1, 0.8, 1)
  group.add(muzzle)

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), red)
  nose.position.set(0, 0.44, 0.45)
  group.add(nose)

  const eyeGeometry = new THREE.SphereGeometry(0.02, 8, 6)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeometry, dark)
    eye.position.set(side * 0.075, 0.52, 0.35)
    group.add(eye)
  }

  const antler = new THREE.CylinderGeometry(0.018, 0.024, 0.2, 6)
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(antler, cream)
    horn.position.set(side * 0.07, 0.65, 0.24)
    horn.rotation.z = side * -0.5
    horn.rotation.x = -0.25
    group.add(horn)
  }

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.045, 8, 18), team)
  scarf.rotation.x = Math.PI / 2
  scarf.position.set(0, 0.4, 0.2)
  group.add(scarf)

  const legGeometry = new THREE.CylinderGeometry(0.032, 0.032, 0.2, 6)
  for (const x of [-0.13, 0.13]) {
    for (const z of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(legGeometry, fur)
      leg.position.set(x, 0.1, z)
      group.add(leg)
    }
  }
  return group
}

function makeStarGeometry(outer: number, inner: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    const x = Math.cos(angle) * radius
    const y = Math.sin(angle) * radius
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: depth / 2,
    bevelThickness: depth / 2,
    bevelSegments: 2,
  })
}

/** A swooping, slightly random flight path from one cell to another. */
function flightCurve(from: THREE.Vector3, to: THREE.Vector3): THREE.CubicBezierCurve3 {
  const distance = from.distanceTo(to)
  const flat = to.clone().sub(from).setY(0)
  if (flat.lengthSq() < 0.0001) flat.set(1, 0, 0)
  flat.normalize()
  const side = new THREE.Vector3(-flat.z, 0, flat.x)
  const sway =
    (0.5 + Math.random() * 0.9) *
    (Math.random() < 0.5 ? -1 : 1) *
    Math.min(1.8, 0.6 + distance * 0.22)
  const lift = Math.min(1.5, 0.5 + distance * 0.2)
  const a = from
    .clone()
    .lerp(to, 0.3)
    .addScaledVector(side, sway)
    .setY(from.y + lift)
  const b = from
    .clone()
    .lerp(to, 0.72)
    .addScaledVector(side, sway * 0.7)
    .setY(to.y + lift * 0.85)
  return new THREE.CubicBezierCurve3(from.clone(), a, b, to.clone())
}

function easeOutBounce(t: number): number {
  const n1 = 7.5625
  const d1 = 2.75
  if (t < 1 / d1) return n1 * t * t
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375
  return n1 * (t -= 2.625 / d1) * t + 0.984375
}

function shortestAngle(from: number, to: number): number {
  const delta = (to - from) % (Math.PI * 2)
  if (delta > Math.PI) return delta - Math.PI * 2
  if (delta < -Math.PI) return delta + Math.PI * 2
  return delta
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}
