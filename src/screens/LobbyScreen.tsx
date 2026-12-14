import { useState } from 'react'
import { Check, Copy, LogOut, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ReindeerMark } from '@/components/ReindeerMark'
import { TEAM_COLORS, TEAM_NAMES } from '@/game/theme'
import { cn } from '@/lib/utils'
import { inviteLink } from '@/lib/roomLink'
import { MAX_PLAYERS, type ConnectionStatus, type LobbyState } from '@/net/protocol'

interface LobbyScreenProps {
  lobby: LobbyState
  playerId: string | null
  isHost: boolean
  status: ConnectionStatus
  error: string | null
  onStart: () => void
  onLeave: () => void
}

export function LobbyScreen({
  lobby,
  playerId,
  isHost,
  status,
  error,
  onStart,
  onLeave,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const shareLink = inviteLink(lobby.code)
  const connected = lobby.players.filter((player) => player.connected).length

  const copy = async (value: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(kind)
      setTimeout(() => setCopied(null), 1600)
    } catch {
      setCopied(null)
    }
  }

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 flex items-center justify-center gap-2 text-snow/70">
        <ReindeerMark className="size-8 text-gold" />
        <span className="font-display text-xl">Petit Renne</span>
      </div>

      <section className="rounded-[30px] bg-paper p-6 text-paper-ink shadow-[0_24px_60px_-24px_rgba(0,0,0,0.65)]">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-paper-muted uppercase">
          Room code
        </p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <span className="font-display text-4xl tracking-[0.18em] text-paper-ink tabular-nums">
            {lobby.code}
          </span>
          <Button
            size="sm"
            variant="outline"
            className="border-paper-line bg-transparent"
            onClick={() => copy(lobby.code, 'code')}
          >
            {copied === 'code' ? (
              <Check data-icon="inline-start" />
            ) : (
              <Copy data-icon="inline-start" />
            )}
            {copied === 'code' ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <button
          type="button"
          onClick={() => copy(shareLink, 'link')}
          className="mt-2 text-left text-xs text-paper-muted underline decoration-paper-line underline-offset-4 hover:text-paper-ink"
        >
          {copied === 'link' ? 'Invite link copied' : 'Copy invite link'}
        </button>

        <div className="my-5 h-px bg-paper-line" />

        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl">Around the board</h2>
          <span className="text-xs text-paper-muted tabular-nums">
            {lobby.players.length}/{MAX_PLAYERS}
          </span>
        </div>

        <ul className="mt-3 flex flex-col gap-2">
          {Array.from({ length: MAX_PLAYERS }, (_, seat) => {
            const player = lobby.players.find((entry) => entry.seat === seat)
            return (
              <li
                key={seat}
                className={cn(
                  'flex h-11 items-center gap-3 rounded-xl border px-3',
                  player ? 'border-paper-line bg-white/45' : 'border-dashed border-paper-line/70',
                )}
              >
                <span
                  className="size-3 rounded-full"
                  style={{ backgroundColor: TEAM_COLORS[seat] }}
                />
                <span
                  className={cn(
                    'flex-1 text-sm',
                    player ? 'font-medium text-paper-ink' : 'text-paper-muted',
                  )}
                >
                  {player?.name ?? `Seat for ${TEAM_NAMES[seat].toLowerCase()}`}
                  {player?.id === playerId && ' (you)'}
                </span>
                {player?.isHost && (
                  <span className="text-[10px] font-semibold tracking-wide text-paper-muted uppercase">
                    Host
                  </span>
                )}
                {player && !player.connected && <WifiOff className="size-4 text-cranberry" />}
                {!player && (
                  <span className="text-[10px] tracking-wide text-paper-muted uppercase">Open</span>
                )}
              </li>
            )
          })}
        </ul>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-cranberry/10 px-3 py-2 text-sm text-cranberry-ink"
          >
            {error}
          </p>
        )}

        <div className="mt-5">
          {isHost ? (
            <Button
              className="h-11 w-full text-base"
              disabled={connected < 2 || status !== 'connected'}
              onClick={onStart}
            >
              {connected < 2 ? 'Waiting for one more player' : 'Deal the board'}
            </Button>
          ) : (
            <p className="text-center text-sm text-paper-muted">
              {status === 'connected'
                ? 'Waiting for the host to deal the board…'
                : 'Connecting to the room…'}
            </p>
          )}
        </div>
      </section>

      <Button
        variant="ghost"
        className="mx-auto mt-4 text-snow/60 hover:text-snow"
        onClick={onLeave}
      >
        <LogOut data-icon="inline-start" />
        Leave room
      </Button>
    </main>
  )
}
