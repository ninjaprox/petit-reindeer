# AGENTS.md

You are working on **Petit Renne**, a four-player Christmas reindeer board game played over
WebRTC. Read [README.md](./README.md), [ARCHITECTURE.md](./ARCHITECTURE.md) and
[PRD.md](./PRD.md) before changing behaviour.

## Commands

| Task      | Command                           |
| --------- | --------------------------------- |
| Install   | `pnpm install`                    |
| Dev       | `pnpm dev` (random port, printed) |
| Test      | `pnpm test`                       |
| Typecheck | `pnpm build`                      |
| Lint      | `pnpm lint`                       |
| Format    | `pnpm format`                     |

Run `pnpm test`, `pnpm lint` and `pnpm build` before calling work done.

## Focus

- The rules engine (`src/game`) is the source of truth. Fix rules there, once, with a test.
- The host is authoritative. Clients send intents, never state.
- Mobile first. If it is awkward one-handed on a 360 px screen, it is wrong.
- Match the existing Christmas visual language; read [DESIGN.md](./DESIGN.md) first.

## Rules

- pnpm only. Do not add dependencies for what the platform or an installed package already does.
- Keep `src/game` free of DOM, React and three.js imports.
- Use `@/` imports, never long relative chains.
- Use semantic tokens (`bg-paper`, `text-snow`, `border-paper-line`), not raw hex in UI code.
  Raw colours belong in `src/index.css` and `src/game/theme.ts`.
- Use existing shadcn/ui components in `src/components/ui` before writing custom markup.
  Spacing with `gap-*`, equal sizes with `size-*`, conditional classes with `cn()`.
- Every interactive element needs hover, focus, disabled and touch states; 44 px hit areas.
- Conventional commits, one concern per commit: `feat:`, `fix:`, `docs:`, `chore:`, `test:`.
- Update the docs when the rules, protocol or visual direction change.
- No hacks or workarounds. If a limitation is accepted, mark it with
  `shortcut: <limit>, <when to upgrade>`.

## Constraints and gotchas

- TypeScript 7: `baseUrl` is removed. `paths` are relative to the tsconfig.
- The Vite dev server picks a random port on purpose.
- The shared ring is **56 cells**, not the classic 52. Every cell is edge-adjacent; do not
  "correct" it to 52. Paths are 62 positions: 55 ring, 6 home lane, centre.
- `GameState.players` is indexed by seat, and `players[i].seat === i`.
- Seat for the local player comes from the authoritative state, not lobby order.
- PeerJS uses the public cloud by default (`new Peer()`); host ids are
  `petit-reindeer-<CODE>` and collisions are retried with a new code.
- Board canvas: call `renderer.setSize(w, h, false)` and let CSS size the canvas 100%.
- The three.js board is lazy-loaded; keep it out of the initial bundle.
- Guests reconnect with a token stored in `localStorage` per room code.
