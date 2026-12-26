/**
 * What a mechanism is, written down. See ./README.md for what each choice does.
 *
 * Lengths are in the units of the box, which is about 200 across whatever its
 * shape, with nought in the middle.
 */
import type { Palette } from "../skin.ts";
import type { Rank, Spec } from "../types.ts";

/** One number for each rank, always in this order: hour, minute, second. */
export type Three = [hour: number, minute: number, second: number];

export interface Chain {
  kind: "chain";
  /** From the pivot out. */
  order: [Rank, Rank, Rank];
  /** The length of each arm, in the order they are hung. */
  lengths: [number, number, number];
  /** Each arm turns from where the last one points, or each from twelve. */
  relative: boolean;
  arms: "line" | "blade" | "link" | "none";
  joints: "dot" | "ring" | "none";
  orbits: "dashed" | "solid" | "last" | "none";
  /** How far the second's arm goes on behind its pivot, of its length. */
  tail: number;
  /** Fitted to where the slow arms have it, so that a chain folded up on itself
   *  is as big as one stretched out. If not, the pivot is in the middle. */
  framed: boolean;
}

export interface Rollers {
  kind: "rollers";
  track: "inside" | "outside" | "lanes" | "nested";
  /** The rim each disc rolls on, and each disc. */
  rims: Three;
  radii: Three;
  disc: "glass" | "solid" | "ring" | "spoked";
  spokes: number;
  /** Dots round the rim. */
  marks: 0 | 4 | 12;
}

export interface Pendulum {
  kind: "pendulum";
  hang: "hung" | "inverted" | "double";
  /** What tells the seconds, since a swing only keeps them. */
  count: "escapement" | "bob" | "travel";
  /** Half the swing, in degrees. */
  swing: number;
  rod: number;
  bob: number;
  weights: "pills" | "collars" | "beads";
  guide: "dashed" | "solid" | "none";
}

export interface Bouncers {
  kind: "bouncers";
  floor: "flat" | "stairs" | "bowl" | "lanes" | "volley";
  radii: Three;
  /** How high the second goes, of the room there is. */
  height: number;
  ball: "solid" | "ring";
  /** Which way the minute runs across the box. */
  leftward: boolean;
  /** Leave a mark on the floor where the second has landed. */
  prints: boolean;
  /** Hang a line from the slower balls to the floor. */
  plumb: boolean;
}

export interface Lamp {
  kind: "lamp";
  posts: "hands" | "pegs";
  /** How far from the middle the lamp goes round. */
  orbit: number;
  /** Where the hour's and minute's posts are, or how long their hands. */
  reach: [hour: number, minute: number];
  /** Bystanders: a ring of small posts that only cast shadows. */
  field: 0 | 6 | 12;
  plate: "disc" | "full";
  /** How long a shadow is: a hand's as a scale from the lamp, a peg's in units. */
  shadow: number;
  soft: boolean;
  /** Draw the arm that carries the lamp. */
  arm: boolean;
}

export interface Camera {
  kind: "camera";
  view: "overlay" | "windows" | "loupe" | "tape";
  frame: "round" | "square";
  zoom: number;
  /** How the windows sit: mirrored across, mirrored down. For a tape, `across`
   *  stands it on end. */
  across: boolean;
  down: boolean;
  /** A tape seen as the front of a drum. */
  drum: boolean;
}

export interface Recorder {
  kind: "recorder";
  record: "strip" | "pen";
  /** Strip charts: to the right of the dial, below it, or one of each. */
  charts: "right" | "below" | "both";
  tell: "hands" | "moons";
  /** The pen's disc: the rim is `teeth[0] / teeth[1]` times as big, so it takes
   *  `teeth[1]` laps to draw the whole figure, which it does in a minute. */
  teeth: [rim: number, disc: number];
  outside: boolean;
  /** How far out the pen is on its disc. */
  pen: number;
}

export interface Crank {
  kind: "crank";
  layout: "rows" | "columns" | "radial";
  throws: Three;
  rods: Three;
  wheel: "ring" | "disc" | "web";
  piston: "block" | "ball" | "ring";
  flip: boolean;
}

export type Machine = Chain | Rollers | Pendulum | Bouncers | Lamp | Camera | Recorder | Crank;

export type Gait = "sweep" | "tick" | "glide" | "stop-to-go";

/** Each is described where it is worked out: ./now.ts, ./effects.ts, and the
 *  machine's own file for the ones only it has. */
export type EffectKind =
  | "ease"
  | "settle"
  | "pulse"
  | "flex"
  | "squash"
  | "wobble"
  | "give"
  | "wake"
  | "ripple"
  | "glow"
  | "recoil"
  | "tension"
  | "flourish"
  | "cascade"
  | "burst"
  | "stumble";

export interface Effect {
  kind: EffectKind;
  /** It is on from this rung up. */
  rung: 1 | 2 | 3 | 4;
  /** How much of it, about 1. */
  amount: number;
}

export interface MechanismSpec extends Spec {
  box: [width: number, height: number];
  palette: Palette;
  machine: Machine;
  stroke: { base: number; ratio: number; cap: "round" | "butt" };
  gait: Gait;
  /** How much of the second a tick takes, at the end of it. */
  lead: number;
  effects: Effect[];
}

export const MARGIN = 16;
