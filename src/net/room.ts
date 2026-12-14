import Peer, { type DataConnection } from 'peerjs'
import { applyMove, applyRoll, createGame, passTurn, rollDie, type GameState } from '@/game/engine'
import {
  MAX_PLAYERS,
  hostPeerId,
  isEmote,
  type Emote,
  makeRoomCode,
  type ClientMessage,
  type ConnectionStatus,
  type HostMessage,
  type LobbyPlayer,
  type LobbyState,
} from './protocol'
import { iceServers } from './ice'

interface HostPlayer {
  id: string
  name: string
  seat: number
  token: string
  peerId: string | null
  connected: boolean
}

export interface HostCallbacks {
  onLobby: (lobby: LobbyState) => void
  onState: (state: GameState) => void
  onStatus: (status: ConnectionStatus) => void
  onError: (message: string) => void
  onCode: (code: string) => void
  onEmote: (seat: number, emoji: Emote) => void
}

const HOST_ID = 'host'

export class HostRoom {
  code: string
  private peer: Peer | null = null
  private conns = new Map<string, DataConnection>()
  private players: HostPlayer[]
  private state: GameState | null = null
  private seq = 0
  private passTimer: ReturnType<typeof setTimeout> | null = null
  private attempts = 0
  private closed = false
  private lastEmote = new Map<string, number>()
  private callbacks: HostCallbacks

  constructor(hostName: string, callbacks: HostCallbacks) {
    this.callbacks = callbacks
    this.code = makeRoomCode()
    this.players = [
      { id: HOST_ID, name: hostName, seat: 0, token: 'host', peerId: null, connected: true },
    ]
    void this.open()
  }

  private async open() {
    this.callbacks.onCode(this.code)
    this.callbacks.onStatus('connecting')
    const ice = await iceServers()
    if (this.closed) return
    const peer = new Peer(hostPeerId(this.code), { config: { iceServers: ice } })
    this.peer = peer

    peer.on('open', () => {
      this.callbacks.onStatus('connected')
      this.broadcastLobby()
    })
    peer.on('connection', (conn) => this.accept(conn))
    peer.on('disconnected', () => {
      if (!this.closed) peer.reconnect()
    })
    peer.on('error', (error) => {
      const type = (error as { type?: string }).type
      if (type === 'unavailable-id' && this.attempts < 3 && !this.closed) {
        // Room code collided on the public signalling server: pick another.
        this.attempts++
        peer.destroy()
        this.code = makeRoomCode()
        void this.open()
        return
      }
      this.callbacks.onStatus(type === 'peer-unavailable' ? 'closed' : 'error')
      this.callbacks.onError(
        type === 'unavailable-id'
          ? 'Could not reserve a room code. Try again.'
          : 'Connection to the signalling server failed.',
      )
    })
  }

  private accept(conn: DataConnection) {
    conn.on('data', (raw) => {
      const message = raw as ClientMessage
      if (!message || typeof message !== 'object') return
      if (message.t === 'join') {
        if (typeof message.name !== 'string' || typeof message.token !== 'string') return
        this.join(conn, message.name, message.token)
        return
      }
      const player = this.playerByPeer(conn.peer)
      if (!player) return
      if (message.t === 'start') this.start(player)
      if (message.t === 'roll') this.roll(player)
      if (message.t === 'move') this.move(player, message.piece)
      if (message.t === 'emote') this.emote(message.emoji, player)
    })
    conn.on('close', () => this.disconnect(conn.peer))
    conn.on('error', () => this.disconnect(conn.peer))
  }

  private join(conn: DataConnection, name: string, token: string) {
    const cleanName = name.trim().slice(0, 16) || 'Guest'
    let player = this.players.find((p) => p.token === token && p.id !== HOST_ID)
    if (player) {
      player.connected = true
      player.peerId = conn.peer
      player.name = cleanName
    } else if (this.state) {
      this.send(conn, { t: 'error', message: 'This game is already in progress.' })
      return
    } else if (this.players.length >= MAX_PLAYERS) {
      this.send(conn, { t: 'error', message: 'This room is full.' })
      return
    } else {
      const seat = this.players.length
      player = {
        id: crypto.randomUUID(),
        name: cleanName,
        seat,
        token,
        peerId: conn.peer,
        connected: true,
      }
      this.players.push(player)
    }
    this.conns.set(conn.peer, conn)
    this.send(conn, { t: 'welcome', playerId: player.id, lobby: this.lobby() })
    this.broadcastLobby()
    if (this.state) this.send(conn, { t: 'state', state: this.state, seq: this.seq })
  }

  private playerByPeer(peerId: string): HostPlayer | undefined {
    return this.players.find((p) => p.peerId === peerId && p.connected)
  }

  private playerById(id: string): HostPlayer | undefined {
    return this.players.find((p) => p.id === id)
  }

  private disconnect(peerId: string) {
    const player = this.players.find((p) => p.peerId === peerId)
    this.conns.delete(peerId)
    if (!player) return
    player.connected = false
    player.peerId = null
    this.broadcastLobby()
    this.schedulePass()
  }

  private lobby(): LobbyState {
    const players: LobbyPlayer[] = this.players.map((p) => ({
      id: p.id,
      name: p.name,
      seat: p.seat,
      connected: p.connected,
      isHost: p.id === HOST_ID,
    }))
    return { code: this.code, hostId: HOST_ID, players, started: this.state !== null }
  }

  private broadcastLobby() {
    const lobby = this.lobby()
    this.callbacks.onLobby(lobby)
    for (const conn of this.conns.values()) this.send(conn, { t: 'lobby', lobby })
  }

  private broadcastState() {
    if (!this.state) return
    this.seq++
    this.callbacks.onState(this.state)
    for (const conn of this.conns.values()) {
      this.send(conn, { t: 'state', state: this.state, seq: this.seq })
    }
    this.schedulePass()
  }

  private send(conn: DataConnection, message: HostMessage) {
    if (conn.open) conn.send(message)
  }

  start(player?: HostPlayer) {
    const actor = player ?? this.players[0]
    if (actor.id !== HOST_ID) return
    const seated = this.players.filter((p) => p.connected)
    if (seated.length < 2) {
      this.callbacks.onError('At least two players are needed to start.')
      return
    }
    this.state = createGame(
      seated.sort((a, b) => a.seat - b.seat).map((p) => ({ id: p.id, name: p.name })),
    )
    this.broadcastLobby()
    this.broadcastState()
  }

  roll(player?: HostPlayer) {
    const actor = player ?? this.players[0]
    if (!this.state || this.state.phase !== 'roll') return
    if (this.state.players[this.state.current].id !== actor.id) return
    this.state = applyRoll(this.state, rollDie())
    this.broadcastState()
  }

  move(player: HostPlayer | undefined, piece: number) {
    const actor = player ?? this.players[0]
    if (!this.state || this.state.phase !== 'move') return
    if (this.state.players[this.state.current].id !== actor.id) return
    this.state = applyMove(this.state, piece)
    this.broadcastState()
  }

  /** Broadcast a preset reaction, throttled per player. */
  emote(emoji: Emote, player?: HostPlayer) {
    if (!isEmote(emoji)) return
    const actor = player ?? this.players[0]
    const now = Date.now()
    if (now - (this.lastEmote.get(actor.id) ?? 0) < 700) return
    this.lastEmote.set(actor.id, now)
    this.callbacks.onEmote(actor.seat, emoji)
    for (const conn of this.conns.values()) {
      this.send(conn, { t: 'emote', seat: actor.seat, emoji })
    }
  }

  /** Skip a disconnected player's turn after a grace period. */
  private schedulePass() {
    if (this.passTimer) clearTimeout(this.passTimer)
    this.passTimer = null
    if (!this.state || this.state.phase === 'over') return
    const current = this.playerById(this.state.players[this.state.current].id)
    if (!current || current.connected) return
    this.passTimer = setTimeout(() => {
      if (!this.state || this.state.phase === 'over') return
      const player = this.playerById(this.state.players[this.state.current].id)
      if (player && !player.connected) {
        this.state = passTurn(this.state)
        this.broadcastState()
      }
    }, 15_000)
  }

  destroy() {
    this.closed = true
    if (this.passTimer) clearTimeout(this.passTimer)
    for (const conn of this.conns.values()) conn.close()
    this.peer?.destroy()
    this.callbacks.onStatus('closed')
  }
}

export interface GuestCallbacks {
  onLobby: (lobby: LobbyState) => void
  onState: (state: GameState) => void
  onStatus: (status: ConnectionStatus) => void
  onError: (message: string) => void
  onPlayerId: (id: string) => void
  onEmote: (seat: number, emoji: Emote) => void
}

export class GuestRoom {
  code: string
  private name: string
  private token: string
  private peer: Peer | null = null
  private conn: DataConnection | null = null
  private retries = 0
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private closed = false
  private callbacks: GuestCallbacks

  constructor(code: string, name: string, callbacks: GuestCallbacks) {
    this.code = code
    this.name = name
    this.callbacks = callbacks
    this.token = this.loadToken()
    void this.open()
  }

  private tokenKey() {
    return `petit-reindeer-token-${this.code}`
  }

  private loadToken(): string {
    const stored = localStorage.getItem(this.tokenKey())
    if (stored) return stored
    const token = crypto.randomUUID()
    localStorage.setItem(this.tokenKey(), token)
    return token
  }

  private async open() {
    if (this.closed) return
    this.callbacks.onStatus(this.retries ? 'reconnecting' : 'connecting')
    const ice = await iceServers()
    if (this.closed) return
    const peer = new Peer({ config: { iceServers: ice } })
    this.peer = peer
    peer.on('open', () => this.connect())
    peer.on('disconnected', () => peer.reconnect())
    peer.on('error', (error) => {
      const type = (error as { type?: string }).type
      if (type === 'peer-unavailable') {
        this.fail('Room not found. Check the code, or ask the host to start a new room.')
        return
      }
      if (type === 'network' || type === 'server-error') this.scheduleRetry()
    })
  }

  private connect() {
    if (!this.peer || this.closed) return
    const conn = this.peer.connect(hostPeerId(this.code), { reliable: true })
    this.conn = conn
    conn.on('open', () => {
      this.retries = 0
      this.callbacks.onStatus('connected')
      conn.send({ t: 'join', name: this.name, token: this.token } satisfies ClientMessage)
    })
    conn.on('data', (raw) => this.receive(raw as HostMessage))
    conn.on('close', () => this.scheduleRetry())
  }

  private receive(message: HostMessage) {
    if (message.t === 'welcome') {
      this.callbacks.onPlayerId(message.playerId)
      this.callbacks.onLobby(message.lobby)
    }
    if (message.t === 'lobby') this.callbacks.onLobby(message.lobby)
    if (message.t === 'state') this.callbacks.onState(message.state)
    if (message.t === 'emote') this.callbacks.onEmote(message.seat, message.emoji)
    if (message.t === 'error') this.callbacks.onError(message.message)
  }

  private scheduleRetry() {
    if (this.closed || this.retryTimer) return
    if (this.retries >= 30) {
      this.fail('Lost connection to the room.')
      return
    }
    this.retries++
    this.callbacks.onStatus('reconnecting')
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      if (this.conn?.open) return
      if (this.peer?.destroyed || this.peer?.disconnected) {
        this.peer?.destroy()
        this.peer = null
        void this.open()
      } else if (this.peer?.open) {
        this.connect()
      } else {
        this.scheduleRetry()
      }
    }, 2000)
  }

  private fail(message: string) {
    this.callbacks.onStatus('error')
    this.callbacks.onError(message)
  }

  send(message: ClientMessage) {
    if (this.conn?.open) this.conn.send(message)
  }

  destroy() {
    this.closed = true
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.conn?.close()
    this.peer?.destroy()
    this.callbacks.onStatus('closed')
  }
}
