# Mechanisms

A mechanism is a small machine that time drives. There is no scale on it. There
are bodies, and the time is the pose they are in: the angle of an arm, where a
disc touches its rim, how far a weight has slid down its rod.

It was read off seven of the kept mirrors, and the test of that is that it can
draw them again. They are in `presets.ts`, and a seed of `like:<name>` gives them:

```
/procedural/mechanism#seeds=like:precession,like:osculated,like:pendulum,like:metronome,like:shadow,like:hand-tips-zoom,like:ufo-radar-ii
```

They are likenesses, not copies. What differs: `pendulum` has an escape wheel,
because the mirror's swing says nothing of which second it is once its numbers
are off; `metronome` gives the hour twelve to cross the box and not twenty-four;
`shadow` has flat shadows and not blurred ones; the second's waves in
`ufo-radar-ii` are one colour, and its dial goes clockwise from twelve.

## The machines

| machine    | what drives what                                              | how one differs from another                                                                                                                          |
| ---------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chain`    | arms hung tip to tail, each at its rank's angle               | hour or minute at the root; angles from the page or from the arm before; lines, blades, slotted links, or no arms (an orrery); joints; orbits; a tail |
| `rollers`  | discs rolling without slipping; where one touches is the time | inside a rim, outside it, in three lanes, or each inside the last; four kinds of disc; the ratios                                                     |
| `pendulum` | a swing on the beat; hour and minute ride the rod             | hung, inverted, or jointed; what counts the seconds: an escape wheel, a pip in the bob, or a pivot that travels; three kinds of weight                |
| `bouncers` | one hop a second, a minute, an hour; across is the unit above | a flat floor, stairs, a bowl, three lanes, or floor and ceiling; marks where the second landed; plumb lines                                           |
| `lamp`     | the second is the light, the others cast shadows              | hands or pegs; the light going round outside them or among them; a ring of bystanders; hard or soft shadows                                           |
| `camera`   | one plain dial, looked at                                     | three cameras laid over each other, three windows, a loupe on the second's tip, or a tape (flat or a drum, level or on end)                           |
| `recorder` | a point and the record of where it has been                   | strip charts of a dial, or a pen on a rolling disc that draws one closed figure a minute                                                              |
| `crank`    | a crank pushing a piston; its pin is where a hand would be    | rows, columns, or three about one centre; wheels; pistons                                                                                             |

The brief had the observer (lamp, camera, recorder) as a part of its own beside
the machine. It is not, here: each came out as a machine with one thing worth
watching, and a lamp over a pendulum was two ideas on one face.

## Every parameter

Lengths are in units of the box, about 200 across.

| where                      | parameter                                       | range                          | what it does                                                           |
| -------------------------- | ----------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------- |
| all                        | `palette`                                       | `../skin.ts`                   | no paper for a lamp; three distinct colours for `overlay`              |
| all                        | `stroke.base`, `ratio`                          | 3.8–6.2, 1.4–1.75              | the hour's stroke, and how much thinner each rank is                   |
| all                        | `stroke.cap`                                    | round ¾, butt ¼                |                                                                        |
| all but pendulum, bouncers | `gait`                                          | sweep, tick, glide, stop-to-go | how the second gets to the next one; the other two have no choice      |
| all                        | `lead`                                          | 0.14–0.34                      | how much of the second a tick takes                                    |
| chain                      | `order`, `relative`, `arms`, `joints`, `orbits` | see above                      |                                                                        |
| chain                      | `lengths`                                       | the last the longest           | in proportion only: `framed` fits them to the box as the slow arms lie |
| chain                      | `tail`                                          | 0, or 0.15–0.3                 | how far the second's arm goes on behind                                |
| rollers                    | `track`, `disc`, `marks`                        | see above; 0, 4, 12            |                                                                        |
| rollers                    | `rims`, `radii`                                 | whole ratios, 2 to 11          | whole, so that a disc's mark closes each lap. Nested ones are 3:2      |
| pendulum                   | `hang`, `count`, `weights`, `guide`             | see above                      |                                                                        |
| pendulum                   | `swing`                                         | 15–28°, less if it must        | half the swing                                                         |
| pendulum                   | `rod`, `bob`                                    | what fits; 8–20                |                                                                        |
| bouncers                   | `floor`, `ball`, `prints`, `plumb`, `leftward`  | see above                      |                                                                        |
| bouncers                   | `radii`                                         | hour 11–17, ratio 1.4–1.65     |                                                                        |
| bouncers                   | `height`                                        | 0.55–0.78                      | of the room; the rest is for the one high bounce                       |
| lamp                       | `posts`, `field`, `soft`, `arm`                 | field 0, 6, 12                 |                                                                        |
| lamp                       | `orbit`                                         | 13–18 or 70–76                 | the light among the pegs, or round them                                |
| lamp                       | `reach`                                         | 18–63                          | where the posts are                                                    |
| lamp                       | `shadow`                                        | ×1.25–1.5; 110–200             | a hand's, scaled from the lamp; a peg's, in units                      |
| lamp                       | `plate`                                         | disc                           | `full` is only for the preset: the light shows the box's edge          |
| camera                     | `view`, `frame`, `across`, `down`, `drum`       | see above                      |                                                                        |
| camera                     | `zoom`                                          | 0.9–3.8, by view               |                                                                        |
| recorder                   | `record`, `charts`, `tell`, `outside`           | see above                      |                                                                        |
| recorder                   | `teeth`                                         | 3/1 to 9/4                     | rim to disc: the first is the cusps, the second the laps               |
| recorder                   | `pen`                                           | 0.6–1                          | how far out on the disc; 1 gives points                                |
| crank                      | `layout`, `wheel`, `piston`, `flip`             | see above                      |                                                                        |
| crank                      | `throws`                                        | second 17–28                   | the second's is the biggest                                            |

## The ladder

Every face eases on rung 1. After that it is dealt its own: one or two effects on
rung 2 and two each on 3 and 4, off its machine's `menu`, each a quarter stronger
or weaker. They are in the spec with the rung they come in at.

| effect     | rung | what it does                                                                                                                                                                                               |
| ---------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ease`     | 1    | a tick has a shape, a swing is harmonic, a hop is a parabola; what must go back to the start as the minute turns travels there in the last second, and a record of the minute is wound back or wiped in it |
| `settle`   | 2    | a tick carries past the mark and comes back: it goes through the beat at the speed the overshoot needs (`strike`), where without this it lands at none                                                     |
| `pulse`    | 2    | the second's body swells                                                                                                                                                                                   |
| `flex`     | 2    | an arm bows as it stops; a rod trails its bob's swing                                                                                                                                                      |
| `squash`   | 2    | a ball flattens on landing and stretches in flight                                                                                                                                                         |
| `wobble`   | 2    | a disc's mark rocks to rest                                                                                                                                                                                |
| `give`     | 2, 3 | the other bodies are jolted a little                                                                                                                                                                       |
| `wake`     | 3    | where the second has just been                                                                                                                                                                             |
| `ripple`   | 3    | a ring leaves it                                                                                                                                                                                           |
| `glow`     | 3    | light round it, between beats                                                                                                                                                                              |
| `recoil`   | 3    | the machine takes the knock, by about one unit                                                                                                                                                             |
| `tension`  | 4    | everything above grows across the minute and lets go                                                                                                                                                       |
| `flourish` | 4    | one whole extra lap as the minute turns; for a ball, one high bounce                                                                                                                                       |
| `cascade`  | 4    | at the turn, a swell runs through the bodies in order                                                                                                                                                      |
| `burst`    | 4    | at the turn, sparks                                                                                                                                                                                        |
| `stumble`  | 4    | one beat in twenty is a clumsy one                                                                                                                                                                         |

**On a whole second all five rungs draw the same frame.** That is the rule "at
rest on the beat" made into something a test can check, and it is checked. So a
return to the start lands on the minute and does not leave from it, and a glow
is dark on the beat and lit between.

## Adding to it

- **A machine:** a type in `spec.ts`, a file in `machines/` that exports a
  `Template` (how it is dealt, what it is called, its menu, how it is drawn), a
  line in `templates.ts` and a weight in `generate.ts`. `body(now)` has to be
  pure: a wake asks it about the past.
- **An effect any machine can have:** `effects.ts`, from where the second's body
  is. One that needs to know the machine: read `on("name")` in its file. Then
  put it on a menu.
- `mechanism.test.ts` and `box.test.ts` run over 300 seeds and will say if it
  leaves the box, moves something on the beat, or keeps time without telling it.

## Left out, and next

- **Meshed gears.** At honest teeth the second to the minute is 60:1, which is a
  train of five wheels or a lie.
- **A Geneva wheel.** One step a minute needs sixty slots to tell the hour's
  minutes, and the shape is only beautiful at six.
- Next: a balance beam; a second pen in the recorder; and a way to deal a run of
  tracks so that two neighbours never get the same machine, which a seed on its
  own cannot do.
