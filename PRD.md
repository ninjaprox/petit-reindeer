# Product Requirements

## Summary

Petit Renne is a free, browser-based Christmas board game for two to four friends who want to
play a short reindeer race together without installing anything or creating an account.

## Audience

Families and friends on a call, or in the same room, who want a light five-to-fifteen minute
game. Most sessions are on a phone, one-handed, while chatting.

## Goals

- Start a game in under 30 seconds: name, create or join, play.
- Feel like a crafted Christmas board game, not a generic web app.
- Work on a phone first, and be comfortable on a laptop.
- Never desync, never let a player cheat, never lose a game to a dropped connection.

## Features

### F1. Home

- Name field, remembered between visits.
- Create a room.
- Join a room with a five-character code, pre-filled from an invite link `/join/CODE`
  (legacy `?room=CODE` links still work).
- Short "How to play" dialog.
- Acceptance: creating a room shows a lobby with a code; invalid codes show a clear error.

### F2. Lobby

- Room code with copy, plus copy invite link.
- Four colour-coded seats; host marked; disconnected players marked.
- Host can start when at least two players are connected.
- Guests see that they are waiting for the host.
- Acceptance: a second player appears on the host's screen within two seconds.

### F3. Match

- Authoritative rules as described below.
- Isometric 3D board, orbitable, initially oriented to the local player's stable.
- Turn indicator, player list with reindeer home counts, die, roll button, contextual hint.
- Quick emoji reactions from a fixed preset.
- Winning dialog with rematch for the host.

### F4. Rules

- Four reindeer per player start in the stable.
- A six is needed to enter the track.
- Six or capture grants an extra roll; three consecutive sixes forfeit the turn.
- Landing on an opponent on an unsafe track square sends it home.
- Safe squares: four entry squares and four star squares.
- Exact roll required to reach the centre.
- First player with all four reindeer in the centre wins.

### F5. Resilience

- Guests reconnect automatically after a short network drop and reclaim their seat.
- A disconnected player's turn is skipped after 15 seconds.
- If the host leaves, the room ends and guests are told.

## Non-goals

- Accounts, matchmaking, rankings, chat, spectators, AI opponents.
- Persistent profiles or saved games.
- Native apps.

## Quality bar

- Mobile-first, safe-area aware, 44 px touch targets.
- Keyboard access to every action, including a focusable move list for the board.
- Reduced-motion support.
- No console errors; no layout overflow at 320 px width.
- Rules engine covered by tests.

## Tech constraints

Vite, TypeScript, pnpm, Tailwind CSS, shadcn/ui (Base UI), three.js, PeerJS, Vitest, oxlint,
Prettier. Latest stable dependency versions.
