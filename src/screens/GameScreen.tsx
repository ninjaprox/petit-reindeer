import { lazy, Suspense, useState } from 'react'
import { LogOut, RotateCcw, WifiOff } from 'lucide-react'

import { Die } from '@/components/Die'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FINISH } from '@/game/board'
import { legalMoves, type GameState } from '@/game/engine'
import { TEAM_COLORS, TEAM_NAMES } from '@/game/theme'
import { cn } from '@/lib/utils'
import { EMOTES, type ConnectionStatus, type Emote, type LobbyState } from '@/net/protocol'

const Board3D = lazy(() =>
  import('@/components/Board3D').then((module) => ({ default: module.Board3D })),
)

const LOADING_LINES = [
  'Calling reindeers home…',
  'Waking the stable lights…',
  'Shuffling the village…',
  'Sprinkling snow on the board…',
  'Untangling the reins…',
]

interface GameScreenProps {
  state: GameState
  lobby: LobbyState
  mySeat: number | null
  isHost: boolean
  status: ConnectionStatus
  error: string | null
  emote: { id: number; seat: number; emoji: Emote } | null
  onEmote: (emoji: Emote) => void
  onRoll: () => void
  onMove: (piece: number) => void
  onStart: () => void
  onLeave: () => void
}

export function GameScreen({
  state,
  lobby,
  mySeat,
  isHost,
  status,
  error,
  emote,
  onEmote,
  onRoll,
  onMove,
  onStart,
  onLeave,
}: GameScreenProps) {
  const [dismissedTurn, setDismissedTurn] = useState<number | null>(null)
  const [loadingLine] = useState(() => LOADING_LINES[Math.floor(Math.random() * LOADING_LINES.length)])
  const current = state.players[state.current]
  const myTurn = mySeat === state.current
  const over = state.phase === 'over'
  const winner = state.winner !== null ? state.players[state.winner] : null
  const moves = myTurn && state.phase === 'move' ? legalMoves(state) : []

  const title = over
    ? `${winner?.name ?? 'Someone'} wins`
    : myTurn
      ? state.phase === 'move'
        ? 'Move a reindeer'
        : 'Your turn'
      : `${current.name} is playing`
  const hint = over
    ? 'The race is done.'
    : myTurn
      ? state.phase === 'move'
        ? 'Tap a reindeer to move.'
        : 'Roll the die.'
      : 'Not your turn.'

  return (
    <div className="flex h-dvh flex-col overflow-hidden text-snow">
      <header className="flex items-center justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-1">
        <Button
          variant="ghost"
          size="icon"
          onClick={onLeave}
          aria-label="Leave room"
          className="text-snow/60 hover:text-snow"
        >
          <LogOut />
        </Button>

        <div
          className="flex min-w-0 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 backdrop-blur"
          aria-live="polite"
        >
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: TEAM_COLORS[current.seat] }}
          />
          <span className="truncate text-xs font-medium">
            {myTurn ? 'Your turn' : `${current.name}'s turn`}
          </span>
        </div>

        <span className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] font-semibold tracking-[0.16em] text-snow/60">
          {lobby.code}
        </span>
      </header>

      <div className="relative min-h-0 flex-1">
        <Suspense
          fallback={
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-snow/70">
              <Spinner className="size-6" />
              <p className="text-sm">{loadingLine}</p>
            </div>
          }
        >
          <Board3D
            state={state}
            room={lobby.code}
            mySeat={mySeat}
            emote={emote}
            onMove={onMove}
            reconnecting={status === 'reconnecting'}
          />
        </Suspense>
        <p className="sr-only" aria-live="polite">
          {emote ? `${state.players[emote.seat]?.name} reacted ${emote.emoji}` : ''}
        </p>
        {status === 'reconnecting' && (
          <div className="absolute inset-x-4 top-3 rounded-full bg-cranberry/90 px-4 py-2 text-center text-xs font-medium text-white">
            Reconnecting…
          </div>
        )}
        {error && (
          <div className="absolute inset-x-4 top-3 rounded-xl bg-cranberry/90 px-4 py-2 text-center text-xs font-medium text-white">
            {error}
          </div>
        )}
      </div>

      <footer className="px-4 pt-2 pb-[max(env(safe-area-inset-bottom),0.9rem)]">
        <ul className="flex gap-2 overflow-x-auto pb-2">
          {state.players.map((player) => {
            const seatPlayer = lobby.players.find((entry) => entry.id === player.id)
            const home = player.pieces.filter((piece) => piece === FINISH).length
            const active = player.seat === state.current && !over
            return (
              <li
                key={player.id}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors',
                  active
                    ? 'border-gold/60 bg-white/10'
                    : 'border-white/10 bg-white/[0.03] text-snow/70',
                )}
              >
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: TEAM_COLORS[player.seat] }}
                />
                <span className="max-w-24 truncate font-medium">
                  {player.name}
                  {player.seat === mySeat && ' (you)'}
                </span>
                <span className="text-snow/50 tabular-nums">{home}/4</span>
                {seatPlayer && !seatPlayer.connected && (
                  <WifiOff className="size-3.5 text-cranberry" aria-label="disconnected" />
                )}
              </li>
            )
          })}
        </ul>

        {moves.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {moves.map((move) => (
              <button
                key={move.piece}
                type="button"
                onClick={() => onMove(move.piece)}
                className="sr-only focus:not-sr-only focus:rounded-full focus:border focus:border-gold/60 focus:bg-white/10 focus:px-3 focus:py-1.5 focus:text-xs focus:text-snow"
              >
                Move reindeer {move.piece + 1}
              </button>
            ))}
          </div>
        )}

        <div className="mb-2 flex items-center justify-between gap-1">
          {EMOTES.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Send ${emoji}`}
              disabled={status !== 'connected'}
              onClick={() => onEmote(emoji)}
              className="grid size-11 place-items-center rounded-full border border-white/10 bg-white/[0.03] text-lg transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-gold/60 focus-visible:outline-none active:scale-95 disabled:opacity-40"
            >
              {emoji}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3 backdrop-blur">
          <Die
            key={`${state.turn}-${state.dice}-${state.lastRoll}`}
            value={state.dice ?? state.lastRoll}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{title}</p>
            <p className="truncate text-xs text-snow/50">{hint}</p>
          </div>
          {over ? (
            isHost ? (
              <Button size="sm" onClick={onStart}>
                <RotateCcw data-icon="inline-start" />
                Again
              </Button>
            ) : (
              <span className="text-xs text-snow/50">Waiting for host</span>
            )
          ) : (
            <Button
              className="h-12 min-w-28 text-base"
              disabled={!myTurn || state.phase !== 'roll'}
              onClick={onRoll}
            >
              Roll
            </Button>
          )}
        </div>
      </footer>

      <Dialog
        open={over && dismissedTurn !== state.turn}
        onOpenChange={(open) => !open && setDismissedTurn(state.turn)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-3xl">
              {winner?.name ?? 'Someone'} wins!
            </DialogTitle>
            <DialogDescription>
              All four reindeer made it home. {winner ? TEAM_NAMES[winner.seat] : ''} takes the
              sleigh.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2">
            {isHost ? (
              <Button className="w-full" onClick={onStart}>
                Play again
              </Button>
            ) : (
              <p className="w-full text-center text-sm text-muted-foreground">
                Waiting for the host to start another race…
              </p>
            )}
            <Button variant="ghost" className="w-full" onClick={onLeave}>
              Back home
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
