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
- A miniature winter village on a pine slab with a brass tray edge. Each team-painted
  courtyard is one of four arrangements, dealt by the room code with one of four stables
  (`classic`, `lodge`, `barn`, `chalet`), the same on every screen: a courtyard with the
  stable at the back and four nests in a square, a corner barn with nests ringed round a well,
  a side shed with two columns of nests between fences, and a paddock with a diamond of
  nests round a trough. Firs, log piles, lanterns, hay, rocks and a team signpost fill the
  rest, and never cover a nest.
- Bevelled ivory track blocks, ring inlays on team entries and four-point inlays on the other
  safe squares. Six rising team steps lead to a folded five-point brass star on dark pine.
- Carved wooden reindeer with red noses, cream muzzles, dark hooves and broad team scarves
  folded over one shoulder. Four breeds share one rig: chestnut `classic`, dark `elder` with
  flat antlers, spotted `fawn` and pale `snow`. The room code deals one breed per team, the same on every screen;
  the scarf alone carries the team colour. Warm side light, cool fill and soft contact
  shadows bring out the facets. Stacks spread and shrink within the occupied cell.
- Orthographic isometric camera with orbit and zoom. Your stable starts at the front.
- Static, dark-edged gold tabs point down at legal local reindeer. Tabs face the camera and
  fan out for teammates sharing a square. The keyboard move list remains available.

## Components

shadcn/ui on Base UI, themed through tokens. Buttons: cranberry primary, pine secondary, ghost
for quiet actions. Radii: 14 px controls, 20 px cards, 30 px paper panels.

## Motion

- 150–250 ms for UI transitions, `cubic-bezier(0.23, 1, 0.32, 1)`.
- Local-seat orientation eases out over 450 ms. A stable exit takes one high bound (480 ms);
  a run follows the track with lower rhythmic hops (280–680 ms) and a soft landing.
- On impact a small puff of snow cues the captured reindeer's higher return (440 ms).
  A finisher rises into a brief gold glint at the star, leaving a parcel in its nest
  (700–920 ms total). Neither effect delays controls or the winning dialog.
- Snow drifts continuously at low contrast. Between moves only occupied stables live: their
  windows glow, chimneys smoke on a loop, and now and then the doors swing open and shut or
  play a welcome (7–14 s apart). Empty stables stay dark and still.
- Resting reindeer idle on their own: a random breathe, look-around or paw clip (4–6 s), then
  a 1.5–7.5 s pause. A move stops the clip at rest pose before the hop.
- With `prefers-reduced-motion`, positions, gifts and orientation settle immediately, with
  no automatic travel, idle or stable clips, effects or orbit inertia. Manual orbit and zoom remain available.

## Writing

Plain, warm, specific. "Deal the board", "Around the board", "Tap a reindeer to move." Sentence
case, no exclamation marks, no filler. Errors say what happened and what to do next.
