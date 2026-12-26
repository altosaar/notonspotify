/**
 * What a procedural face is: a seed, the choices grown from it, and the face
 * those choices draw.
 *
 *   seed  →  spec  →  face
 *
 * The step in the middle is the point. A spec is plain JSON: every choice the
 * generator made, written down. That is what gets kept when a face is saved, so
 * a kept face stays the face it was after the generator has moved on — the seed
 * alone would only say where to look, in a generator that may since have
 * changed its mind. It is also what a person can read, diff, and edit by hand.
 *
 * Two families grow faces here, ./readout and ./mechanism. Each is a `System`.
 * Nothing else in the app knows how many there are.
 */
import type { Face } from "../kit.ts";

/** The three things a clock here tells, heaviest first. See ./phases.ts. */
export type Rank = "hour" | "minute" | "second";

/**
 * How much a face does beyond telling the time, as a ladder. Each rung keeps
 * everything under it and adds a layer: that is what "juice" is in the sense
 * the word is used at https://garden.bradwoods.io/notes/design/juice — effects
 * the face would still work without.
 *
 *   0  dry         exact and nothing else: every position a plain function of time
 *   1  eased       the tick has a shape; things arrive rather than appear
 *   2  responsive  the tick has consequences: overshoot, a pulse, a short trail
 *   3  alive       one event, several answers: neighbours nudge, light, the
 *                  minute's rollover gets a movement of its own
 *   4  showy       anticipation and release: tension that builds to the rollover,
 *                  a burst when it comes, something rare. The ceiling, not the aim
 *
 * Which effects sit on which rung is the face's own business, and is what makes
 * two faces on the same rung different from each other.
 *
 * On a whole second the rung does not show: see the two rules in ./motion.ts.
 */
export type Juice = 0 | 1 | 2 | 3 | 4;

export const JUICE_NAMES = ["dry", "eased", "responsive", "alive", "showy"] as const;

/** The part of a spec every system shares. Each extends it with its own choices. */
export interface Spec {
  /** Which system grew it: its `id`. */
  system: string;
  /** Bumped when an old spec would no longer draw the face it used to. */
  version: number;
  seed: string;
  /**
   * The rung this face was dealt. A viewer may ask for another — the gallery
   * has a control for it — so `build` has to honour whatever is here, 0 to 4,
   * for any spec: turn the face's effects on up to this rung and no further.
   */
  juice: Juice;
  /** The choices under the names a person would use, for the caption:
   *  `{ layout: "concentric", mark: "arc", palette: "slate" }`. */
  traits: Record<string, string>;
}

export interface System<S extends Spec = Spec> {
  /** A word, lower case: it is in file names, URLs and the kept file's keys. */
  id: string;
  label: string;
  /** A sentence on what the family is, for the top of the gallery. */
  about: string;
  /**
   * Every choice, from a seed. Pure: the same seed gives a deep-equal spec
   * every time, on every machine, and the spec survives JSON unchanged.
   */
  generate(seed: string): S;
  /** The face a spec draws. Reads nothing but the spec. */
  build(spec: S): Face;
}
