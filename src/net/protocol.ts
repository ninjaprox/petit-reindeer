import type { GameState } from '@/game/engine'

export const MAX_PLAYERS = 4
export const EMOTES = ['🎄', '🎁', '⭐', '😂', '😭', '👏'] as const
export type Emote = (typeof EMOTES)[number]

export function isEmote(value: unknown): value is Emote {
  return typeof value === 'string' && (EMOTES as readonly string[]).includes(value)
}
export const ROOM_CODE_LENGTH = 5
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function makeRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH))
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('')
}

export function hostPeerId(code: string): string {
  return `petit-reindeer-${code.toUpperCase()}`
}

export function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z2-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH)
}

export interface LobbyPlayer {
  id: string
  name: string
  seat: number
  connected: boolean
  isHost: boolean
}

export interface LobbyState {
  code: string
  hostId: string
  players: LobbyPlayer[]
  started: boolean
}

export type ClientMessage =
  | { t: 'join'; name: string; token: string }
  | { t: 'start' }
  | { t: 'roll' }
  | { t: 'move'; piece: number }
  | { t: 'emote'; emoji: Emote }

export type HostMessage =
  | { t: 'welcome'; playerId: string; lobby: LobbyState }
  | { t: 'lobby'; lobby: LobbyState }
  | { t: 'state'; state: GameState; seq: number }
  | { t: 'emote'; seat: number; emoji: Emote }
  | { t: 'error'; message: string }

export type ConnectionStatus =
  'idle' | 'connecting' | 'connected' | 'reconnecting' | 'closed' | 'error'
