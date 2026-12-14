# Design

## Direction

**A Christmas tabletop diorama at dusk.** Deep pine shadow, warm paper, snow-lit tiles, a gold
star at the centre, and little wooden reindeer. The interface is the paper invitation and the
brass game pieces; the board is the lit table.

The mood is quiet and crafted, not loud or cartoonish. One festive idea per screen, no
decoration that does not help you play.

## Tokens

Defined once in `src/index.css` and mirrored for WebGL in `src/game/theme.ts`.

| Token        | Value     | Use                              |
| ------------ | --------- | -------------------------------- |
| `night`      | `#0C221C` | page background                  |
| `pine`       | `#123128` | panels, board base               |
| `pine-light` | `#1A4436` | raised surfaces                  |
| `snow`       | `#F7F0DF` | text on pine, paper, board tiles |
| `gold`       | `#E0B457` | accents, safe squares, the star  |
| `cranberry`  | `#B8384A` | primary action, seat 1           |
| `frost`      | `#8FB6C4` | seat 4, cool highlight           |

Seat colours: Cranberry `#C24A56`, Pine `#3C7A58`, Gold `#D9A441`, Frost `#7FA8B8`.

Background is never flat: two soft radial glows over the night pine, with slow drifting snow.

## Typography

- **Fraunces Variable** for display: titles, room codes, the winner. A soft, slightly wonky
  serif that feels like a printed Christmas storybook.
- **DM Sans Variable** for everything else: readable at 12–16 px, friendly without being cute.

Scale: display 48–64, title 28–32, heading 20–24, body 14–16, meta 11–12. Weight and opacity
carry hierarchy before size does.

## Layout

- Mobile first, single column, max width 28rem, centred on larger screens.
- Paper card for home and lobby; dark glass for in-game chrome.
- The board owns the centre of the game screen; controls sit in a single bottom bar above the
  safe area.
- Generous vertical rhythm: 4 px base, 8/12/16/24/32 steps.

## The board

- 15×15 grid, 56-cell ring, six-cell home lanes, central star.
- Snowy tiles on a dark pine slab with a thin gold tray edge.
- Team-coloured stables with four snow nests, gold safe squares.
- Each home lane climbs as six stair blocks in the team colour, up to a raised star platform at the centre.
- Reindeer built from primitives: warm brown body, cream antlers and muzzle, team scarf, red
  nose. They hop between tiles and spread out when stacked.
- Isometric orthographic camera; orbit and zoom; the current player's stable rotates to the
  front.
- Movable reindeer wear a pulsing gold ring.

## Components

shadcn/ui on Base UI, themed through tokens. Buttons: cranberry primary, pine secondary, ghost
for quiet actions. Radii: 14 px controls, 20 px cards, 30 px paper panels.

## Motion

- 150–250 ms for UI transitions, `cubic-bezier(0.23, 1, 0.32, 1)`.
- Board rotation 450 ms ease-out; piece hops ~380 ms.
- Snow drifts continuously, very low contrast.
- Everything honours `prefers-reduced-motion`.

## Writing

Plain, warm, specific. "Deal the board", "Around the board", "Tap a reindeer to move." Sentence
case, no exclamation marks, no filler. Errors say what happened and what to do next.
