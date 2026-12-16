# Architecture

## Overview

Petit Renne is a static single-page app with no game server. One player's browser is the
authoritative host; the others are thin clients connected through WebRTC data channels.

```
┌─────────────┐   WebRTC data channel   ┌─────────────┐
│  Guest UI   │ ──────────────────────▶ │  Host UI    │
│  (React)    │ ◀────────────────────── │  (React)    │
└─────────────┘   full game state       │  rules      │
                                       │  engine     │
┌─────────────┐                         │             │
│  Guest UI   │ ◀─────────────────────▶ │             │
└─────────────┘                         └─────────────┘
        signalling via PeerJS cloud (metadata only)
        ICE relay via Cloudflare TURN
```

## Layers

### `src/game` — rules engine

Pure, framework-free TypeScript. `board.ts` defines the 15×15 grid geometry:

- `RING`: the 56-cell shared track, clockwise.
- `seatPath(seat)`: a player's 62 positions: 55 ring cells, six home-lane cells, then the centre.
- `SAFE_RING_INDEX`, `START_RING`, `BASE_ORIGIN`, `yardTurn`.

The ring is 56 cells rather than the classic 52 because this board keeps every move
edge-adjacent, including the four corner turns. It makes the 3D path continuous and the rules
no more complex.

`engine.ts` is a pure state machine:

```ts
GameState { players, current, dice, lastRoll, phase: 'roll' | 'move' | 'over', sixes, winner, lastMove, turn }
applyRoll(state, value): GameState
applyMove(state, piece): GameState
legalMoves(state): Move[]
passTurn(state): GameState
```

All randomness is a parameter (`applyRoll` takes the die value), so the host owns the only
source of randomness (`rollDie()` using `crypto.getRandomValues`) and the engine is fully
deterministic and testable. Illegal actions return the same state object.

Captures compare absolute ring cells, not path positions, so a piece can only be captured on
the shared track and never in its own home lane. Finished pieces leave the board into the
centre.

### `src/net` — transport

PeerJS handles signalling and NAT traversal; the public PeerServer cloud provides session
metadata, and Cloudflare TURN relays media when a direct path fails. TURN credentials are
minted by the `/api/turn` Vercel Function from `TURN_KEY_ID` and `TURN_KEY_API_TOKEN`, so the
TURN key stays server-side. Host peer id: `petit-reindeer-<CODE>`.

The host is authoritative:

- Guests send intents only: `join`, `start`, `roll`, `move`, `emote`.
- The host validates that the sender is the current player, applies the engine, and broadcasts
  the full `GameState` with a sequence number.
- Guests render state; they never compute rules. There is nothing to cheat.

Reconnection: each guest stores a random token in `localStorage` per room code. On reconnect
the host matches the token to the existing seat and resends the current state. A disconnected
player's turn is auto-passed after 15 seconds.

Host peer-id collisions on the public server are retried with a fresh room code (up to three
times). Serialization is PeerJS's default binary channel (`reliable: true`).

### `src/scene` — 3D board

three.js with an `OrthographicCamera` for a true isometric read and `OrbitControls` for orbit
and zoom. Board coordinates map `(x, y)` to world `(x - 7, 0, y - 7)`.

- `BoardScene` orients the local stable toward the starting camera (450 ms ease). Ordinary
  turns do not undo manual orbit. The board and three.js load only through lazy `Board3D`.
- `models.ts` bakes rigid vertex-coloured parts into shared faceted meshes. Reindeer are
  skinned glTF breeds in `src/assets/reindeer/`, loaded before the lazy board chunk resolves,
  cloned with `SkeletonUtils` and tinted through their `Team` material. Each has its own
  `AnimationMixer`. Build each breed from its Blender export with
  `gltf-transform resample` → `weld` → `meshopt --level high` (decoded by three's `MeshoptDecoder`).
  Stables are animated glTF variants in `src/assets/stables/` (`Idle_Smoke` loop, `Doors_*`,
  `Welcome_Home`), each with a mixer; the `Window` material is cloned per seat to switch the
  lights. `YARDS` holds four yard arrangements (stable, nests, props) in yard space, where -z
  and +x back onto the board edges; the room code deals one per seat. Props come from one
  `src/assets/props.glb` kit and are baked by `furnish()` into a single occluding mesh,
  except live lantern panes. Both are built in Blender in the sibling
  `reindeer/stable` and `reindeer/props` folders and exported with `weld` (or `resample`) →
  `meshopt --level high`; prop clones keep their node transform, which dequantizes positions.
  `models.test.ts` checks every breed's clips, scarf, ground contact and height, every
  stable's clips, tint and footprint, and that no yard prop or stable covers a nest. The board uses
  one render pass, feathered contact footprints, no shadow maps and at most 2× pixel ratio.
- Each `(seat, piece)` has a fixed nest, animal, parcel, shadow and selection tab. Layout uses
  `seatPath`, the dealt yard's nests and absolute `cellKey` stacks, never an interpolated position.
- `motion.ts` compares consecutive snapshots, not turn numbers or `lastMove` alone. Only a
  witnessed legal move with matching source, destination and victim changes gets playback.
  The actor follows ordered cells; captures return after impact. A finish hands over to a gift.
  Stack offsets adjust without a leap. The elapsed-time loop never queues turns or sends intents.
- New physical changes supersede playback. Initial, ambiguous, reset and replacement snapshots
  snap into place. `Board3D` suspends motion on reconnect until a new snapshot arrives, not
  merely until the transport connects. A fresh legal choice cannot be held up by travel.
- The loop reads the system reduced-motion preference, settling motion and disabling damping
  when enabled. Manual orbit, zoom, selection and the DOM keyboard controls remain available.
- Picking resolves the nearest visible model or tab before checking local legality. A 22 px
  radius fills gaps around pieces. A press must release on the same choice; movement over
  8 CSS px, another pointer, wheel, cancellation or capture loss invalidates it. Cleanup
  stops the frame, observers and controls and disposes shared GPU resources once.

### `src/screens`, `src/components`, `src/hooks`

React UI. `useRoom()` owns one `HostRoom` or `GuestRoom` and exposes lobby, game state and
actions. Screens are `Home → Lobby → Game`; the game-over dialog is part of the game screen.
The seat is derived from the authoritative state, not from lobby order, so colours always
match the board.

## Design decisions

- **Host-authoritative, not peer-to-peer consensus.** A full state broadcast is a few
  kilobytes and removes all desync and cheating classes.
- **No server.** Keeps the product free to host and private by default; the tradeoff is that
  the host's connection is the room.
- **Pure engine, imperative 3D.** Rules are unit-tested without a DOM; rendering is a separate
  concern.
- **CSS/DOM for the interface, WebGL only for the board.** Text, dialogs, dice and controls stay
  accessible and crisp; the board is the one place 3D pays off.

## Testing

`pnpm test` runs Vitest over the engine: board adjacency, path continuity, six-to-leave,
extra turns, three-six forfeit, exact finish, captures, safe squares, and winning.
Scene tests cover geometry construction, transition classification and waypoint sampling.
The networking layer is exercised manually with two browser sessions.
