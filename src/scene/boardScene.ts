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
  yardTurn,
  type Cell,
} from '@/game/board'
import { STABLE, cellKey, legalMoves, type GameState } from '@/game/engine'
import { PALETTE as P, TEAM_COLORS } from '@/game/theme'
import {
  Carving,
  footprint,
  furnish,
  YARDS,
  modelLoader,
  parcel,
  reindeer,
  stable,
  star,
  tab,
  tabGeometry,
} from '@/scene/models'
import {
  classifyTransition,
  progress,
  sample,
  timing,
  type Timing,
  type Transition,
} from '@/scene/motion'

const load = (urls: Record<string, string>) =>
  Promise.all(Object.values(urls).map((url) => modelLoader.loadAsync(url)))
// The lazy board chunk resolves once every model is parsed, so nothing pops in.
const [breeds, stables, [kit]] = await Promise.all([
  load(
    import.meta.glob('@/assets/reindeer/*.glb', { query: '?url', import: 'default', eager: true }),
  ),
  load(
    import.meta.glob('@/assets/stables/*.glb', { query: '?url', import: 'default', eager: true }),
  ),
  load(import.meta.glob('@/assets/props.glb', { query: '?url', import: 'default', eager: true })),
])

const TILE = 0.16
const YARD = 0.29
const NEST = 0.4
const STAGE = 0.65
const paths = TEAM_COLORS.map((_, seat) => seatPath(seat))
const stepTop = (index: number) => 0.2 + 0.06 * index
function world(cell: Cell, y = 0) {
  return new THREE.Vector3(cell.x - CENTER.x, y, cell.y - CENTER.y)
}
function waypoint(seat: number, pos: number) {
  return world(
    paths[seat][pos],
    pos === FINISH ? STAGE + 0.17 : pos < RING_STEPS ? TILE : stepTop(pos - RING_STEPS),
  )
}
function direction(a: THREE.Vector3, b: THREE.Vector3) {
  return Math.atan2(b.x - a.x, b.z - a.z)
}
function turn(from: number, to: number, t: number) {
  const delta = to - from
  return from + Math.atan2(Math.sin(delta), Math.cos(delta)) * t
}

interface Motion {
  start: number
  route: THREE.Vector3[]
  scale: number
  facing: number
  timing: Timing | null // null: make room for a stack mate without jumping
  variation: number
}
interface StableView {
  mixer: THREE.AnimationMixer
  window: THREE.MeshStandardMaterial
  lit: boolean
  awake: boolean
  open: boolean
  nextAt: number
}
interface PieceView {
  seat: number
  piece: number
  group: THREE.Object3D
  body: THREE.Mesh[]
  mixer: THREE.AnimationMixer
  clips: THREE.AnimationClip[]
  idleAt: number
  clipEnd: number
  gift: THREE.Mesh
  marker: THREE.Mesh
  tabOffset: number | null
  face: THREE.MeshBasicMaterial
  shadow: ReturnType<typeof footprint>
  nest: THREE.Vector3
  target: THREE.Vector3
  facing: number
  scale: number
  pos: number | undefined
  motion: Motion | null
}

export class BoardScene {
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  private scene = new THREE.Scene()
  private board = new THREE.Group()
  private camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200)
  private controls: OrbitControls
  private pieces: PieceView[] = []
  private stables: StableView[] = []
  private buildings: THREE.Mesh[] = []
  private shadow = footprint()
  private brass = new THREE.MeshStandardMaterial({
    color: P.gold,
    roughness: 0.4,
    metalness: 0.24,
    emissive: P.gold,
    emissiveIntensity: 0,
  })
  private flecks: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>[] = []
  private accent: { start: number; at: THREE.Vector3; gold: boolean } | null = null
  private emote: { view: PieceView; sprite: THREE.Sprite; start: number } | null = null
  private previous: GameState | null = null
  private reconnect = false
  private reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  private rotation = { from: 0, to: 0, start: 0 }
  private frame = 0
  private last = performance.now()
  private resizeObserver = new ResizeObserver(() => this.resize())
  private events = new AbortController()
  private container: HTMLElement
  private onPiece: (piece: number) => void
  private raycaster = new THREE.Raycaster()
  private pointers = new Set<number>()
  private press: { x: number; y: number; view: PieceView } | null = null
  private hover: PieceView | null = null

  /** `room` seeds the breed and stable draws, so every player at the table sees the same village. */
  constructor(container: HTMLElement, room: string, onPiece: (piece: number) => void) {
    this.container = container
    this.onPiece = onPiece
    const canvas = this.renderer.domElement
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.03
    Object.assign(canvas.style, {
      display: 'block',
      width: '100%',
      height: '100%',
      touchAction: 'none',
      cursor: 'grab',
    })
    container.appendChild(canvas)
    this.camera.position.set(1, 1.05, 1).setLength(50)
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.target.set(0, 0.2, 0)
    this.controls.enablePan = false
    this.controls.enableDamping = !this.reduce.matches
    this.controls.dampingFactor = 0.08
    this.controls.minPolarAngle = 0.45
    this.controls.maxPolarAngle = 1.15
    this.controls.minZoom = 0.75
    this.controls.maxZoom = 2.6
    this.controls.zoomSpeed = 0.7

    const key = new THREE.DirectionalLight(P.candle, 2.25)
    key.position.set(12, 15, -4)
    const rim = new THREE.DirectionalLight(P.rim, 0.97)
    rim.position.set(-9, 7, 12)
    this.scene.add(this.board, key, rim, new THREE.HemisphereLight(P.sky, P.pine, 1.25))
    this.buildBoard(room)
    const options = { signal: this.events.signal }
    canvas.addEventListener('pointerdown', this.handleDown, options)
    canvas.addEventListener('pointermove', this.handleMove, options)
    canvas.addEventListener('pointerup', this.handleUp, options)
    canvas.addEventListener('pointercancel', this.cancelPointer, options)
    canvas.addEventListener('lostpointercapture', this.cancelPointer, options)
    canvas.addEventListener('wheel', this.cancelPress, options)
    canvas.addEventListener(
      'pointerleave',
      () => {
        if (!this.pointers.size) this.cancelPress()
      },
      options,
    )
    this.resizeObserver.observe(container)
    this.resize()
    this.loop()
  }

  private buildBoard(room: string) {
    const a = new Carving()
    for (const [width, height, y, color] of [
      [16.3, 0.22, -0.82, P.gold],
      [15.91, 0.8, -0.4, P.pine],
      [15.3, 0.14, -0.02, P.pineLight],
    ] as const) {
      a.paint(color, new RoundedBoxGeometry(width, height, width, 2, 0.28), 0, y, 0)
    }
    const tread = new RoundedBoxGeometry(0.88, 0.085, 0.88, 1, 0.038)
    const block = (cell: Cell, y: number, color: string) => {
      const { x, z } = world(cell)
      a.box(color === P.snow ? P.snowShade : color, x, y / 2 - 0.021, z, 0.84, y - 0.07, 0.84)
      a.paint(color, tread.clone(), x, y - 0.0425, z)
    }
    RING.forEach((cell, index) => {
      const seat = START_RING.indexOf(index)
      block(cell, TILE, TEAM_COLORS[seat] ?? P.snow)
      if (!SAFE_RING_INDEX.has(index)) return
      const { x, z } = world(cell)
      a.paint(P.pine, new THREE.CylinderGeometry(0.268, 0.268, 0.008, 12), x, TILE + 0.004, z)
      if (seat >= 0)
        a.paint(
          P.goldLight,
          new THREE.RingGeometry(0.165, 0.223, 12).rotateX(-Math.PI / 2),
          x,
          TILE + 0.01,
          z,
        )
      else a.paint(P.goldLight, star(4, 0.245, 0), x, TILE + 0.01, z)
    })
    const arrow = tabGeometry()
    // FNV-1a of the room code: a random-looking breed per team, the same on every device.
    const hash = (text: string) =>
      [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0
    const deal = <T>(items: T[], salt: string) =>
      items
        .map((item, i) => ({ item, key: hash(`${salt}${i}:${room.toUpperCase()}`) }))
        .sort((a, b) => a.key - b.key)
        .map(({ item }) => item)
    const herd = deal(breeds, ''),
      village = deal(stables, 'stable:'),
      plans = deal(YARDS, 'yard:'),
      props = new Carving(),
      contacts = new THREE.Group()
    const contact = (at: THREE.Vector3, size: THREE.Vector3, turn = 0) => {
      const patch = this.shadow.clone()
      patch.scale.set(size.x + 0.45, 1, size.z + 0.45)
      patch.position.copy(at).setY(YARD + 0.006)
      patch.rotation.y = turn
      contacts.add(patch)
    }
    TEAM_COLORS.forEach((team, seat) => {
      paths[seat].slice(RING_STEPS, FINISH).forEach((cell, i) => block(cell, stepTop(i), team))
      const origin = BASE_ORIGIN[seat]
      const center = world({ x: origin.x + 2.5, y: origin.y + 2.5 })
      for (const [width, y, h, color] of [
        [5.79, 0.11, 0.15, P.timber],
        [5.82, 0.196, 0.13, team],
        [5.24, 0.258, 0.064, P.snowShade],
      ] as const) {
        a.paint(color, new RoundedBoxGeometry(width, h, width, 1, 0.07), center.x, y, center.z)
      }
      const yard = new THREE.Group()
      yard.position.copy(center).setY(YARD)
      yard.rotation.y = yardTurn(seat)
      yard.updateMatrix()
      const variant = village[seat % village.length]
      const window = new THREE.MeshStandardMaterial()
      variant.scene.traverse((part) => {
        if (part instanceof THREE.Mesh && part.material.name === 'Window')
          window.copy(part.material)
      })
      const plan = plans[seat % plans.length],
        [x, z, turn = 0] = plan.stable,
        building = stable(variant, team, window),
        size = new THREE.Box3().setFromObject(building).getSize(new THREE.Vector3())
      building.position.set(x, 0, z).applyMatrix4(yard.matrix)
      building.rotation.y = yard.rotation.y + turn
      contact(building.position, size, building.rotation.y)
      this.stables.push({
        mixer: new THREE.AnimationMixer(building),
        window,
        lit: false,
        awake: false,
        open: false,
        nextAt: 0,
      })
      building.traverse((obj) => obj instanceof THREE.Mesh && this.buildings.push(obj))
      const { glow, tall } = furnish(props, kit.scene, plan, yard, team, window)
      for (const box of tall)
        contact(box.getCenter(new THREE.Vector3()), box.getSize(new THREE.Vector3()))
      this.board.add(building, glow)
      const breed = herd[seat % herd.length],
        present = parcel(team)
      plan.nests.forEach(([x, z], piece) => {
        const nest = new THREE.Vector3(x, 0, z).applyMatrix4(yard.matrix).setY(NEST)
        a.paint(
          P.ice,
          new THREE.CylinderGeometry(0.605, 0.65, 0.065, 16),
          nest.x,
          YARD + 0.031,
          nest.z,
        )
        a.paint(
          P.snow,
          new THREE.CylinderGeometry(0.54, 0.583, 0.065, 16),
          nest.x,
          NEST - 0.0325,
          nest.z,
        )
        const { animal: group, body } = reindeer(breed, team),
          gift = present.clone(),
          shadow = this.shadow.clone()
        shadow.material = this.shadow.material.clone()
        const { marker, face } = tab(arrow)
        group.visible = gift.visible = marker.visible = shadow.visible = false
        gift.position.copy(nest)
        this.board.add(group, gift, shadow, marker)
        this.pieces.push({
          seat,
          piece,
          group,
          body,
          mixer: new THREE.AnimationMixer(group),
          clips: breed.animations,
          idleAt: performance.now() + Math.random() * 6000,
          clipEnd: 0,
          gift,
          shadow,
          marker,
          tabOffset: null,
          face: face.material,
          nest,
          target: nest.clone(),
          pos: undefined,
          motion: null,
          facing: 0,
          scale: 1,
        })
      })
    })
    a.paint(P.pine, new THREE.CylinderGeometry(0.51, 0.55, STAGE, 24), 0, STAGE / 2, 0)
    a.paint(P.gold, new THREE.CylinderGeometry(0.55, 0.55, 0.08, 24), 0, STAGE - 0.06, 0)
    const destination = new THREE.Mesh(star(5, 0.495, 0.17), this.brass)
    destination.position.y = STAGE + 0.006
    const yards = props.mesh()
    this.buildings.push(yards)
    this.board.add(destination, a.mesh(), yards, contacts)
    const fleck = new THREE.Mesh(
      new THREE.OctahedronGeometry(1),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    )
    for (let i = 0; i < 6; i++) {
      const part = fleck.clone()
      part.visible = false
      this.flecks.push(part)
      this.board.add(part)
    }
  }

  /** Pops a player's emote above one of their reindeer. */
  showEmote(seat: number, emoji: string) {
    const herd = this.pieces.filter((v) => v.seat === seat && v.group.visible)
    const context = herd.length ? document.createElement('canvas').getContext('2d') : null
    if (!context) return
    this.clearEmote()
    const canvas = context.canvas
    canvas.width = canvas.height = 128
    context.font = '104px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(emoji, 64, 70)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
    )
    sprite.center.set(0.5, 0)
    sprite.renderOrder = 10
    this.board.add(sprite)
    this.emote = {
      view: herd[Math.floor(Math.random() * herd.length)],
      sprite,
      start: performance.now(),
    }
  }

  private clearEmote() {
    if (!this.emote) return
    const { sprite } = this.emote
    this.board.remove(sprite)
    sprite.material.map?.dispose()
    sprite.material.dispose()
    this.emote = null
  }

  private popEmote(now: number) {
    if (!this.emote) return
    const { view, sprite } = this.emote
    const p = progress(now - this.emote.start, 2600)
    const still = this.reduce.matches
    sprite.position.copy(view.group.position)
    sprite.position.y += 1.15 * view.group.scale.x + 0.9 + (still ? 0 : 0.35 * p)
    sprite.scale.setScalar(0.8 * (still ? 1 : 0.7 + 0.3 * Math.min(1, p * 6)))
    sprite.material.opacity = still ? 1 - p : Math.min(1, p * 8) * (p > 0.75 ? (1 - p) / 0.25 : 1)
    if (p === 1) this.clearEmote()
  }

  suspendMotion() {
    this.reconnect = true
    this.settle()
  }

  setState(state: GameState, mySeat: number | null) {
    const replace = this.reconnect && state !== this.previous
    if (replace) this.reconnect = false
    const event = classifyTransition(replace ? null : this.previous, state)
    const now = performance.now()
    this.previous = state
    const home = BASE_ORIGIN[mySeat ?? state.current]
    const to = Math.PI / 4 - Math.atan2(home.x + 2.5 - CENTER.x, home.y + 2.5 - CENTER.y)
    if (this.rotation.to !== to) this.rotation = { from: this.board.rotation.y, to, start: now }
    if (this.reduce.matches || replace) this.board.rotation.y = this.rotation.from = to
    this.cancelPress()
    const legal = new Set(mySeat === state.current ? legalMoves(state).map((m) => m.piece) : [])
    for (const v of this.pieces) v.marker.visible = v.seat === mySeat && legal.has(v.piece)
    if (event.kind !== 'unchanged') {
      this.settlePieces()
      this.layout(state)
      if (event.kind === 'move' && !this.reduce.matches) this.play(event, now)
      for (const v of this.pieces) if (!v.motion) this.rest(v)
    }
    // An extra roll can make the traveller selectable again before it lands.
    if (this.pieces.some((v) => v.marker.visible && v.motion)) this.settlePieces()
  }

  private layout(state: GameState) {
    const stacks = new Map<string, PieceView[]>()
    this.stables.forEach((view, seat) => {
      view.lit = !!state.players[seat]
      view.window.emissiveIntensity = view.lit ? 1 : 0
    })
    for (const v of this.pieces) {
      const pos = state.players[v.seat]?.pieces[v.piece]
      v.pos = pos
      v.scale = 1
      v.tabOffset = null
      if (pos === undefined) continue
      if (pos === STABLE) {
        v.target.copy(v.nest)
        v.facing = direction(v.nest, waypoint(v.seat, 0))
      } else {
        v.target.copy(waypoint(v.seat, pos))
        if (pos === FINISH) continue
        v.facing = direction(v.target, waypoint(v.seat, pos + 1))
        const key = cellKey(v.seat, pos)
        const stack = stacks.get(key) ?? []
        stack.push(v)
        stacks.set(key, stack)
      }
    }
    for (const stack of stacks.values()) {
      const n = stack.length
      if (n < 2) continue
      stack.forEach((v, i) => {
        const teammates = stack.filter((other) => other.seat === v.seat)
        if (teammates.length > 1) v.tabOffset = teammates.indexOf(v) - (teammates.length - 1) / 2
        const angle = (2 * Math.PI * i) / n
        const radius = n === 2 ? 0.235 : 0.302
        v.scale = n === 2 ? 0.76 : Math.min(0.62, 1.16 / Math.sqrt(n))
        if (n <= 4) {
          v.target.x += Math.cos(angle) * radius
          v.target.z += Math.sin(angle) * radius
        } else {
          const cols = Math.ceil(Math.sqrt(n))
          v.target.x += (((i % cols) - (cols - 1) / 2) * 0.88) / cols
          v.target.z += ((Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * 0.88) / cols
        }
      })
    }
  }

  private play({ actor, move, victims }: Extract<Transition, { kind: 'move' }>, now: number) {
    const t = timing(move.from, move.to)
    const at = this.pieces[actor].target
    if (victims.length || move.to === FINISH)
      this.accent = { start: now + t.impact, at, gold: move.to === FINISH }
    this.pieces.forEach((v, id) => {
      const victim = victims.indexOf(id)
      if (!v.group.visible) return
      const route = [v.group.position.clone()]
      if (id === actor) {
        for (let i = move.from + 1; i < move.to; i++) route.push(waypoint(v.seat, i))
      } else if (victim < 0 && v.target.equals(v.group.position) && v.scale === v.group.scale.x)
        return
      route.push(v.target)
      v.motion = {
        start: now + (victim >= 0 ? t.impact : 0),
        route,
        scale: v.group.scale.x,
        facing: v.group.rotation.y,
        timing: id === actor ? t : victim >= 0 ? timing(move.to, STABLE) : null,
        variation: victim < 0 ? 0 : victim % 4,
      }
    })
  }

  /** Idle clips start and end at rest; between them the reindeer stands still. */
  private idle(v: PieceView, now: number, delta: number) {
    if (v.motion || this.reduce.matches || !v.group.visible) {
      // Stopping restores the rest pose, so a hop never starts mid-paw.
      if (v.clipEnd > now) v.mixer.stopAllAction()
      v.clipEnd = 0
      v.idleAt = Math.max(v.idleAt, now + 1500 + Math.random() * 3000)
      return
    }
    if (now >= v.idleAt) {
      const clip = v.clips[Math.floor(Math.random() * v.clips.length)]
      v.mixer.clipAction(clip).reset().setLoop(THREE.LoopOnce, 1).play()
      v.clipEnd = now + clip.duration * 1000
      v.idleAt = v.clipEnd + 1500 + Math.random() * 6000
    }
    v.mixer.update(delta)
  }

  /** Lived-in stables smoke on a loop and open their doors now and then. */
  private bustle(view: StableView, now: number, delta: number) {
    if (!view.lit || this.reduce.matches) {
      // Stopping restores the rest pose: doors shut, chimney still.
      if (view.awake) view.mixer.stopAllAction()
      view.awake = view.open = false
      view.nextAt = Math.max(view.nextAt, now + 2000 + Math.random() * 6000)
      return
    }
    if (!view.awake) view.mixer.clipAction('Idle_Smoke')!.play()
    view.awake = true
    if (now >= view.nextAt) {
      const name = view.open ? 'Doors_Close' : Math.random() < 0.5 ? 'Doors_Open' : 'Welcome_Home'
      // The door clips share bones: only one runs at a time.
      for (const other of ['Doors_Open', 'Doors_Close', 'Welcome_Home'])
        view.mixer.existingAction(other)?.stop()
      const action = view.mixer.clipAction(name)!.reset().setLoop(THREE.LoopOnce, 1)
      action.clampWhenFinished = name === 'Doors_Open'
      action.play()
      view.open = name === 'Doors_Open'
      view.nextAt =
        now + action.getClip().duration * 1000 + (view.open ? 2500 : 7000) * (1 + Math.random())
    }
    view.mixer.update(delta)
  }

  private contact(v: PieceView, point: THREE.Vector3, size: number, lift = 0) {
    v.shadow.position.copy(point)
    v.shadow.position.y += 0.012
    v.shadow.rotation.y = v.group.rotation.y
    const span = size * (1 - 0.42 * lift)
    v.shadow.scale.set(0.71 * span, 1, 0.86 * span)
    v.shadow.material.opacity = 0.69 * Math.max(0, 1 - lift)
  }

  private rest(v: PieceView) {
    v.motion = null
    v.shadow.visible = v.pos !== undefined
    v.group.visible = v.shadow.visible && v.pos !== FINISH
    v.gift.visible = v.pos === FINISH
    v.gift.position.copy(v.nest)
    v.gift.scale.setScalar(1)
    v.group.position.copy(v.target)
    v.group.rotation.set(0, v.facing, 0, 'YXZ')
    v.group.scale.setScalar(v.scale)
    this.contact(v, v.gift.visible ? v.nest : v.target, v.scale)
  }

  private settlePieces() {
    this.accent = null
    this.brass.emissiveIntensity = 0
    for (const part of this.flecks) part.visible = false
    for (const v of this.pieces) this.rest(v)
  }

  private settle() {
    this.settlePieces()
    this.board.rotation.y = this.rotation.from = this.rotation.to
  }

  private animate(v: PieceView, m: Motion, now: number) {
    const elapsed = now - m.start
    if (elapsed < 0) return
    const t = m.timing
    if (elapsed >= (t?.duration ?? 100)) return this.rest(v)
    const group = v.group
    if (!t) {
      const f = elapsed / 100
      group.position.lerpVectors(m.route[0], v.target, f)
      group.scale.setScalar(THREE.MathUtils.lerp(m.scale, v.scale, f))
      this.contact(v, group.position, group.scale.x)
      return
    }
    const pose = sample(t, elapsed, m.route.length - 1, m.variation)
    if (pose.gather === 1) {
      group.visible = false
      v.gift.visible = true
      const drop = progress(elapsed - t.impact - 180, 200)
      v.gift.position.y = NEST + 0.25 * Math.pow(Math.max(0, 1 - drop * 1.4), 2)
      v.gift.scale.y = 1 - 0.07 * Math.sin(Math.PI * progress(drop - 0.7, 0.3))
      this.contact(v, v.nest, 1, v.gift.position.y - NEST)
      return
    }
    const { index, fraction } = pose
    const a = m.route[index],
      b = m.route[index + 1]
    const heading = direction(a, b)
    const next = m.route[index + 2]
    const facing = next ? direction(b, next) : v.facing
    const yaw = turn(
      index === 0 ? turn(m.facing, heading, progress(elapsed, t.prep + 35)) : heading,
      facing,
      progress(fraction - 0.68, 0.32),
    )
    group.rotation.set(pose.pitch, yaw, 0, 'YXZ')
    const size = THREE.MathUtils.lerp(m.scale, v.scale, pose.travel) * (1 - pose.gather)
    group.scale.set(size, size * (1 - pose.squash), size)
    group.position.lerpVectors(a, b, fraction)
    this.contact(v, group.position, size, pose.lift)
    v.shadow.position.y = (fraction < 0.5 ? a.y : b.y) + 0.012
    // Direct flights cross variable-height roofs and yards. Fade out between supports.
    if (t.kind === 'exit' || t.kind === 'return')
      v.shadow.material.opacity *= Math.max(0, 1 - 12 * Math.min(fraction, 1 - fraction))
    group.position.y += pose.lift
  }

  private sparkle(now: number) {
    if (!this.accent) return
    const { start, at, gold } = this.accent
    const p = progress(now - start, gold ? 270 : 210)
    this.brass.emissiveIntensity = gold ? Math.sin(Math.PI * p) * 1.55 : 0
    this.flecks.forEach((part, i) => {
      part.visible = p > 0 && p < 1
      if (!part.visible) return
      const angle = (i * Math.PI) / 3
      const radius = 0.32 + p * (gold ? 0.69 : 0.58)
      const height = gold ? 0.25 + p * (0.8 + 0.32 * (i % 2)) : 0.17 + 0.57 * Math.sin(Math.PI * p)
      part.position.set(
        at.x + radius * Math.cos(angle),
        at.y + height,
        at.z + radius * Math.sin(angle),
      )
      part.scale.set(0.094, gold ? 0.235 : 0.12, 0.094)
      part.rotation.z = gold ? 0.35 * Math.sin(angle) : angle + 3 * p
      part.material.color.set(gold ? P.gold : P.snow)
      part.material.opacity = 1 - p * p
    })
    if (p === 1) this.accent = null
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.container
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    const height = Math.max(15, (22.5 * h) / w)
    this.camera.right = (height * w) / h / 2
    this.camera.left = -this.camera.right
    this.camera.top = height / 2
    this.camera.bottom = -this.camera.top
    this.camera.updateProjectionMatrix()
  }

  private highlight(view: PieceView | null) {
    this.hover?.face.color.set(P.gold)
    this.hover = view
    view?.face.color.set(this.press ? P.brass : P.goldLight)
    this.renderer.domElement.style.cursor = view
      ? 'pointer'
      : this.pointers.size
        ? 'grabbing'
        : 'grab'
  }
  private cancelPress = () => {
    this.press = null
    this.highlight(null)
  }
  private cancelPointer = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId)
    this.cancelPress()
  }
  private handleDown = (e: PointerEvent) => {
    this.pointers.add(e.pointerId)
    if (this.pointers.size > 1 || e.button !== 0) return this.cancelPress()
    const view = this.pick(e)
    this.press = view ? { x: e.clientX, y: e.clientY, view } : null
    this.highlight(view)
  }
  private handleMove = (e: PointerEvent) => {
    if (!this.pointers.size) this.highlight(this.pick(e))
    else if (this.press && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > 8)
      this.cancelPress()
  }
  private handleUp = (e: PointerEvent) => {
    const press = this.press
    const accepted =
      this.pointers.has(e.pointerId) &&
      this.pointers.size === 1 &&
      press &&
      Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 8
    this.cancelPointer(e)
    if (accepted && this.pick(e) === press.view) this.onPiece(press.view.piece)
  }

  private pick(e: PointerEvent) {
    if (!this.pieces.some((v) => v.marker.visible)) return null
    const r = this.renderer.domElement.getBoundingClientRect()
    const x = e.clientX - r.left,
      y = e.clientY - r.top
    this.raycaster.setFromCamera(
      new THREE.Vector2((x / r.width) * 2 - 1, 1 - (y / r.height) * 2),
      this.camera,
    )
    const targets = this.pieces.flatMap((v) => [
      ...(v.group.visible ? v.body : []),
      ...[v.marker, v.gift].filter((mesh) => mesh.visible),
    ])
    const hit = this.raycaster.intersectObjects([...targets, ...this.buildings], false)[0]
    if (hit)
      return (
        this.pieces.find(
          (v) =>
            v.marker.visible &&
            (v.body.includes(hit.object as THREE.Mesh) || v.marker === hit.object),
        ) ?? null
      )
    // Fill gaps between legs and antlers. An opposing silhouette also owns its gaps.
    let nearest: PieceView | null = null,
      distance = 22
    for (const v of this.pieces) {
      if (!v.group.visible) continue
      const p = new THREE.Vector3(0, 0.52, 0).applyMatrix4(v.group.matrixWorld).project(this.camera)
      const d = Math.hypot(x - ((1 + p.x) * r.width) / 2, y - ((1 - p.y) * r.height) / 2)
      if (d < distance) {
        distance = d
        nearest = v
      }
    }
    return nearest?.marker.visible ? nearest : null
  }

  private loop = () => {
    this.frame = requestAnimationFrame(this.loop)
    const now = performance.now()
    const delta = Math.min(now - this.last, 100) / 1000
    this.last = now
    // Some browsers update matches without firing a change event during playback.
    if (this.controls.enableDamping === this.reduce.matches) {
      this.controls.enableDamping = !this.reduce.matches
      if (this.reduce.matches) this.settle()
    }
    this.controls.update()
    const { from, to, start } = this.rotation
    this.board.rotation.y = turn(
      from,
      to,
      this.reduce.matches ? 1 : 1 - (1 - progress(now - start, 450)) ** 3,
    )
    for (const view of this.stables) this.bustle(view, now, delta)
    for (const v of this.pieces) {
      if (v.motion) this.animate(v, v.motion, now)
      this.idle(v, now, delta)
      if (v.marker.visible) {
        const marker = v.marker
        marker.quaternion.copy(this.board.quaternion).invert().multiply(this.camera.quaternion)
        if (v.tabOffset !== null && v.pos !== undefined) {
          const cell = paths[v.seat][v.pos]
          marker.position.set(cell.x - CENTER.x, v.target.y, cell.y - CENTER.y)
        } else marker.position.copy(v.target)
        marker.position.y += 1.2 * v.scale
        marker.translateY(0.41 + Math.max(0, 0.8 - this.controls.getPolarAngle()) * 0.65)
        marker.translateX(0.47 * (v.tabOffset ?? 0))
        marker.scale.setScalar(v.tabOffset !== null ? 0.7 : Math.max(0.76, v.scale))
      }
    }
    this.sparkle(now)
    this.popEmote(now)
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.events.abort()
    this.controls.dispose()
    const resources = new Set<THREE.BufferGeometry | THREE.Material>()
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) obj.skeleton.dispose()
      if (obj instanceof THREE.Mesh) {
        resources.add(obj.geometry)
        resources.add(obj.material)
      }
    })
    for (const resource of resources) resource.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
