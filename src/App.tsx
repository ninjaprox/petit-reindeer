import { Snowfall } from '@/components/Snowfall'
import { Spinner } from '@/components/ui/spinner'
import { useRoom } from '@/hooks/useRoom'
import { roomCodeFromLocation } from '@/lib/roomLink'
import { GameScreen } from '@/screens/GameScreen'
import { HomeScreen } from '@/screens/HomeScreen'
import { LobbyScreen } from '@/screens/LobbyScreen'

export default function App() {
  const room = useRoom()
  const isHost = room.role === 'host'
  const initialCode = roomCodeFromLocation()

  let screen
  if (!room.role) {
    screen = (
      <HomeScreen
        error={room.error}
        initialCode={initialCode}
        onHost={room.hostGame}
        onJoin={room.joinGame}
        onDismissError={room.clearError}
      />
    )
  } else if (room.lobby && room.state) {
    screen = (
      <GameScreen
        state={room.state}
        lobby={room.lobby}
        mySeat={room.mySeat}
        isHost={isHost}
        status={room.status}
        error={room.error}
        onRoll={room.roll}
        onMove={room.move}
        emote={room.emote}
        onEmote={room.sendEmote}
        onStart={room.startGame}
        onLeave={room.leave}
      />
    )
  } else if (room.lobby) {
    screen = (
      <LobbyScreen
        lobby={room.lobby}
        playerId={room.playerId}
        isHost={isHost}
        status={room.status}
        error={room.error}
        onStart={room.startGame}
        onLeave={room.leave}
      />
    )
  } else {
    screen = (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 text-snow/70">
        <Spinner className="size-6" />
        <p className="text-sm">{room.error ?? 'Joining the room…'}</p>
        <button type="button" className="text-xs underline underline-offset-4" onClick={room.leave}>
          Cancel
        </button>
      </main>
    )
  }

  return (
    <div className="app-bg min-h-dvh">
      <Snowfall />
      {screen}
    </div>
  )
}
