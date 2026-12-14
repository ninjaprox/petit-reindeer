import { useState } from 'react'
import { ReindeerMark } from '@/components/ReindeerMark'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { normalizeCode } from '@/net/protocol'

interface HomeScreenProps {
  error: string | null
  initialCode: string
  onHost: (name: string) => void
  onJoin: (code: string, name: string) => void
  onDismissError: () => void
}

const NAME_KEY = 'petit-reindeer-name'

export function HomeScreen({
  error,
  initialCode,
  onHost,
  onJoin,
  onDismissError,
}: HomeScreenProps) {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const [code, setCode] = useState(initialCode)

  const rememberName = (value: string) => {
    setName(value)
    localStorage.setItem(NAME_KEY, value)
  }
  const ready = name.trim().length > 0
  const joinCode = normalizeCode(code)

  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <header className="mb-7 text-center">
        <ReindeerMark className="mx-auto mb-2 size-16 text-gold" />
        <h1 className="font-display text-6xl leading-none text-snow">Petit Renne</h1>
        <p className="mx-auto mt-4 max-w-xs text-sm leading-relaxed text-snow/60">
          A cosy reindeer race for two to four players, wherever they are.
        </p>
      </header>

      <section className="rounded-[30px] bg-paper p-5 text-paper-ink shadow-[0_24px_60px_-24px_rgba(0,0,0,0.65)] sm:p-6">
        <label
          htmlFor="player-name"
          className="text-xs font-semibold tracking-wide text-paper-muted"
        >
          Your name
        </label>
        <Input
          id="player-name"
          value={name}
          onChange={(event) => rememberName(event.target.value.slice(0, 16))}
          placeholder="Rudolph"
          autoComplete="nickname"
          className="mt-2 h-11 border-paper-line bg-white/60 text-base text-paper-ink placeholder:text-paper-ink/35"
        />

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-cranberry/30 bg-cranberry/10 px-3 py-2 text-sm text-cranberry-ink"
          >
            <span className="flex-1">{error}</span>
            <button
              type="button"
              onClick={onDismissError}
              className="text-xs font-semibold underline underline-offset-2"
            >
              Dismiss
            </button>
          </div>
        )}

        <Button
          className="mt-5 h-11 w-full text-base"
          disabled={!ready}
          onClick={() => ready && onHost(name.trim())}
        >
          Create a room
        </Button>

        <div className="my-5 flex items-center gap-3 text-[11px] font-medium tracking-wide text-paper-muted">
          <span className="h-px flex-1 bg-paper-line" />
          or join one
          <span className="h-px flex-1 bg-paper-line" />
        </div>

        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (ready && joinCode.length === 5) onJoin(joinCode, name.trim())
          }}
        >
          <Input
            value={code}
            onChange={(event) => setCode(normalizeCode(event.target.value))}
            placeholder="CODE"
            aria-label="Room code"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className="h-11 flex-1 border-paper-line bg-white/60 text-base tracking-[0.28em] text-paper-ink uppercase placeholder:tracking-[0.2em] placeholder:text-paper-ink/35"
          />
          <Button
            type="submit"
            variant="secondary"
            className="h-11 px-5"
            disabled={!ready || joinCode.length !== 5}
          >
            Join
          </Button>
        </form>
      </section>

      <div className="mt-5 flex justify-center">
        <Dialog>
          <DialogTrigger
            render={
              <Button variant="ghost" className="text-snow/70 hover:text-snow">
                How to play
              </Button>
            }
          />
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="font-display text-2xl">How to play</DialogTitle>
              <DialogDescription>Four reindeer each, one board, first home wins.</DialogDescription>
            </DialogHeader>
            <ul className="flex flex-col gap-3 text-sm leading-relaxed text-foreground/80">
              <li>Roll a six to lead a reindeer out of your stable.</li>
              <li>Land on an opponent to send it back home. Marked squares are safe.</li>
              <li>A six, or a capture, earns you another roll.</li>
              <li>Bring every reindeer to the star with an exact roll.</li>
            </ul>
            <p className="text-xs text-muted-foreground">
              Drag the board to orbit it, pinch to zoom.
            </p>
          </DialogContent>
        </Dialog>
      </div>
    </main>
  )
}
