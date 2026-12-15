# Petit Renne

![Petit Renne](./public/og-cover.png)

A cosy Christmas reindeer race for two to four players, played together over the web.

Petit Renne is a Ludo-style board game: each player leads four reindeer out of their stable,
around a snowy track, and into the star at the centre. Players create a room, share a five-letter
code, and the host's browser runs the game while everyone else connects to it directly over
WebRTC.

## Demo

Two 30-second walkthroughs, recorded in `demo/`:

- [Desktop](./demo/petit-reindeer-30s.mp4) (1280×720)
- [Mobile](./demo/petit-reindeer-mobile-30s.mp4) (390×844, phone-sized)

## Play

1. Open the app and enter your name.
2. **Create a room** to host, or enter a friend's code and **Join**.
3. The host deals the board once two to four players are in.
4. Roll a six to leave your stable, tap a reindeer to move it, and bring all four home.

The board starts with your stable nearest you. Drag to orbit, pinch or scroll to zoom.
Gold tabs point to your legal moves. A reindeer that reaches the centre leaves a wrapped
present in its original nest.

## Rules

- Four reindeer per player. A six is required to leave the stable.
- Rolling a six, or capturing an opponent, grants another roll. Three sixes in a row forfeit the turn.
- Landing on an opponent sends it back to its stable, unless the square is safe.
- Safe squares are the four entry squares and the four marked star squares.
- A reindeer must reach the centre with an exact roll.
- The first player to bring all four reindeer home wins.

## Stack

Vite, React, TypeScript, Tailwind CSS, shadcn/ui on Base UI, three.js, PeerJS.
WebRTC uses Cloudflare TURN when the deployment provides credentials.
The rules engine is framework-free TypeScript and is covered by Vitest.

## Development

```bash
pnpm install
pnpm dev      # random port each run, printed in the terminal
pnpm test     # rules, board models and motion
pnpm build    # typecheck and production build
pnpm lint     # oxlint
```

Requires Node 20+ and pnpm.

## Project layout

```
src/
  game/       board geometry, rules engine and tests
  net/        PeerJS room transport, ICE servers and wire protocol
  scene/      three.js isometric board
  components/ UI primitives and board wrapper
  screens/    home, lobby and game screens
  hooks/      room state hook
```

## Hosting

The app is a static site; deploy the `dist/` output anywhere. Multiplayer uses the public
PeerJS signalling cloud (`0.peerjs.com`) by default, so no server is needed for signalling.
For heavy traffic, point PeerJS at your own signalling server.

The Vercel deployment also serves `/api/turn`, which mints short-lived Cloudflare TURN
credentials so connections survive strict NATs. Set `TURN_KEY_ID` and
`TURN_KEY_API_TOKEN` in the project environment (never in the client bundle). Without them
the endpoint answers 503 and peers fall back to STUN. It is a Vercel Function, so use
`vercel dev` rather than `pnpm dev` when testing TURN locally.

The canonical URLs in `index.html`, `invite.html`, `public/robots.txt` and `public/sitemap.xml`
point at https://reindeer.vinhis.me. Replace that origin with yours when you deploy a
fork.

See [PRD.md](./PRD.md) for the product definition, [ARCHITECTURE.md](./ARCHITECTURE.md) for the
technical design, [DESIGN.md](./DESIGN.md) for the visual language, and [AGENTS.md](./AGENTS.md)
for working conventions.

## License

[MIT](./LICENSE) © Vinh Nguyen. Bundled libraries keep their own licenses (three.js,
PeerJS, React and friends are MIT/ISC; DM Sans and Fraunces are OFL).
