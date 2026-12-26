# Readouts

A readout is **a mark riding a path, at three ranks**: hour, minute and second.
Seven of the kept mirrors are exactly that. They differ in the path, in how three
of them are laid out, in the mark, and in what is drawn between the three. Here
those four are choices, and a seed makes them.

To look: `npx astro dev`, then `/procedural/readout`. The seven mirrors, redrawn in
this grammar, are at
`#seeds=like:eclipse,like:chromatic,like:tria,like:isochron,like:photo-phinish,like:ufo-radar-ii-2,like:bar-chart`.

| file          | what is in it                                                           |
| ------------- | ----------------------------------------------------------------------- |
| `spec.ts`     | what a face is made of, and how big each part is                        |
| `path.ts`     | the shapes, as arithmetic: a point, a length, a part, the next lane     |
| `table.ts`    | what goes with what, how often, and `faults`: what is wrong with a spec |
| `generate.ts` | the choices, from a seed                                                |
| `layout.ts`   | where the three lanes go, given how wide the marks are                  |
| `effects.ts`  | which effects suit a face, and dealing them                             |
| `pose.ts`     | where everything is at a moment. All of the motion, no drawing          |
| `draw.ts`     | the DOM, once, and the attributes after that                            |
| `presets.ts`  | the seven mirrors, by hand                                              |

The layout and palette are drawn once. A structure (shape, marks, link, furniture)
is then tried with up to forty sets of sizes, and given up for another only if none
fits. A spec holds three finished lanes in coordinates, so a kept face does not
move if the solver changes, and can be edited by hand.

## The parameters

The shorter side of the box is 200 units, so 2 units are 1%.

| parameter   | range                                                                                                    | what it does                                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `layout`    | concentric 40, shared 20, split 17, cluster 12, stack 11 (%)                                             | nested; all on one path; one path cut in three; three dials; three lines            |
| `box`       | 200×200, 300×200, 400×200                                                                                | wide for stadiums, half circles, rows                                               |
| `lanes`     | circle, squircle (n 3–5), polygon (3, 4, 5, 6 or 8 sides), stadium, arc (180–300°), segment              | the path each rank rides                                                            |
| `marks`     | fill, bead, comet, sector, hand, sweep, cells, gap                                                       | what shows where a rank has got to. Three alike, or two and one                     |
| bead        | dot, ring, pill, bar, pointer, car; 12–17, ×1.25 where it is alone; each rank 1.3–1.5 smaller            |                                                                                     |
| fill, gap   | 5–15 wide by layout; ratio 1–1.35 nested, 1.3–1.65 elsewhere                                             | the second never under 2.2                                                          |
| cells       | tick, dot, block; 12 for the hour, 60 for the others; 9–16 tall, 16–26 in a stack                        | unlit ones are the same or 45–70% as tall                                           |
| comet       | 16–40% of the path                                                                                       | how long the tail is                                                                |
| `link`      | none, hull, chords, spokes, blend                                                                        | what is between the three. Blend is light added where sectors overlap, on dark only |
| `furniture` | rail (none, hairline, band, dashed), index (0, 4, 12, 60), start line, pin, plate (dial, moon), bearings | what is there when nothing moves. Three kinds at most                               |
| `cap`       | round 68%, butt 32%                                                                                      |                                                                                     |
| `paint`     | flat, gradient                                                                                           | a gradient runs each rank's colour into the next one's                              |
| `gait`      | sweep, tick, step, stop-to-go                                                                            | how the second gets to the next one. A trait, not a rung                            |
| `palette`   | `../skin.ts`                                                                                             |                                                                                     |
| `effects`   | below; `gain` 0.75–1.3, `span` up to 1 s                                                                 | the face's signature                                                                |

## The ladder

A face has the effects marked _always_ if they apply, at most one more on rung 1,
and two each from rungs 2, 3 and 4, out of those that have something to act on.

| rung | effect     | what it does                                                                                                                                        |
| ---- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `ease`     | _always, on a tick._ Moves in the last part of the second, lands on the beat                                                                        |
| 1    | `drain`    | _always, on what leaves a trail._ The tail catches the head as the minute ends                                                                      |
| 1    | `flyback`  | _always, on an open path._ The bead goes back to the start                                                                                          |
| 1    | `breathe`  | larger on one second, smaller on the next, by a few percent                                                                                         |
| 1    | `surge`    | a sweep that hurries and waits, on time at each beat                                                                                                |
| 2    | `settle`   | carries past the mark and comes back. A tick lands at the speed it leaves at, so it is one movement, and not after the turn on a path with two ends |
| 2    | `swell`    | the mark grows on the beat and lets go                                                                                                              |
| 2    | `wake`     | a streak behind the mark                                                                                                                            |
| 2    | `flash`    | light on the cell or index just reached, or a sector's leading edge                                                                                 |
| 3    | `follow`   | the minute gives with each tick, the hour later and less                                                                                            |
| 3    | `glow`     | light round the second's mark, and only there                                                                                                       |
| 3    | `ripple`   | a ring leaves the mark                                                                                                                              |
| 3    | `kick`     | the minute takes a step of its own at the turn                                                                                                      |
| 3    | `flex`     | the sides of the hull bow                                                                                                                           |
| 3    | `cascade`  | light passes from lane to lane                                                                                                                      |
| 3    | `nod`      | the lanes give inward, one after another                                                                                                            |
| 4    | `tension`  | overshoot, swell and glow build through the minute and are gone after it                                                                            |
| 4    | `burst`    | eleven dots thrown from the mark at the turn                                                                                                        |
| 4    | `scatter`  | sixty cells go out, each at a time of its own                                                                                                       |
| 4    | `collapse` | the second's lane falls in to the middle                                                                                                            |
| 4    | `lap`      | a light goes once along each lane                                                                                                                   |
| 4    | `visitor`  | something crosses, for a second in every thirteen                                                                                                   |

On a whole second the pose on rung 4 is the pose on rung 0; a test says so. That is
why the drain comes _before_ the turn: at 60.0 the second reads nought, and nothing
may be left to empty.

A path with two ends (an arc, a line, each third of a `split`) has the near end to
get back to as well. A bead or a hand flies back along it. A fill or a comet drains
into its head a little early, and that dot goes out at the far end while another
comes up at the near one, so that on the beat they have changed places. A comet
with a hull, chords or spokes tied to it flies back instead, or the link would jump.
All this is from rung 1 up. On rung 0 the second is simply at the start again.

## Where the presets fall short

- **chromatic** has conic gradients. SVG has none, so these are linear ones.
- **ufo-radar-ii-2** has a glitching contact and a banner. The banner is writing;
  the contact is `visitor`, without the flicker. Its trails of dots are not here.
- **photo-phinish** has tyres, and a dashed line at the start.
- **bar-chart** has 24 hours, taller fifth cells, cells that stand on a baseline,
  and its red on the hour. Here it is 12, all alike and centred, and the red is on
  what moves.
- **tria**'s sides meet at the corners, closer than the generator lets lanes be.

## Adding to it

- **An effect:** its rung in `EFFECTS` (`spec.ts`), when it fits in `DEALS`
  (`effects.ts`), its number in `pose.ts`, its drawing in `draw.ts`. It must be 0
  at every whole second.
- **A mark:** `Mark`, `girth` and `reach` in `spec.ts`, a case in `markOf`
  (`draw.ts`) and in `makeMarks` (`generate.ts`), and a line in `TABLE`.
- **A shape:** a case in `pieces` (`path.ts`), and one in `shapeFrom` (`layout.ts`).
- **A rule:** a line in `faults`. The generator draws again until it is kept.

Any of these changes which face a seed gives. A kept face is its spec, so it stays.

## Next

- Tune the second by watching: the gains were set from stills either side of a beat.
- More for the split layout, where the hour and minute can be short dashes.
- An outpaint method of its own: the lanes are known, so rings could go on outward.
