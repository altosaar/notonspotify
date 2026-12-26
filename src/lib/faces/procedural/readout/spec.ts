/**
 * What a readout is made of.
 *
 * A readout is a mark riding a path, at three ranks. The spec says it literally:
 * three `lanes`, three `marks`, what is drawn between them and what is there when
 * nothing moves. The layouts (nested, side by side, one path cut in three) are how
 * the generator arrives at three lanes. By the time a spec is written down they
 * have become coordinates, so the drawing knows nothing about layouts, and a lane
 * can be moved by hand.
 *
 * Units: the shorter side of the box is 200, whatever its shape.
 */
import type { Palette } from "../skin.ts";
import type { Rank, Spec } from "../types.ts";
import type { Path } from "./path.ts";

export type Layout = "concentric" | "shared" | "split" | "stack" | "cluster";

export type BeadShape = "dot" | "ring" | "pill" | "bar" | "pointer" | "car";

export type Mark =
  /** A shape at the point, turning with the path. */
  | { kind: "bead"; shape: BeadShape; size: number }
  /** The path stroked from its start to now, with a dot of `head` across at its end (0: none). */
  | { kind: "fill"; width: number; head: number }
  /** Stroked from `length` of the path behind now, up to now, fading to the tail. */
  | { kind: "comet"; width: number; length: number; head: number }
  /** Everything between the centre and the path, from its start to now. */
  | { kind: "sector"; opacity: number }
  /** A line to the point from `inner` of the way out. Below 0 it has a tail. */
  | { kind: "hand"; width: number; inner: number; tip: number }
  /** A hand with an afterglow, `wake` of a turn long, and a dot at its end. */
  | { kind: "sweep"; width: number; wake: number; tip: number }
  /** The path in `count` pieces, lit up to now. `idle` is the unlit ones' width. */
  | { kind: "cells"; count: number; cell: "tick" | "dot" | "block"; width: number; idle: number }
  /** The whole path, with `notch` of it missing at the point. */
  | { kind: "gap"; width: number; notch: number };

export type MarkKind = Mark["kind"];

export type Link = "none" | "hull" | "chords" | "spokes" | "blend";

export interface Furniture {
  /** The path itself, where nothing has got to yet. */
  rail: "none" | "hairline" | "band" | "dashed";
  /** Marks round the outside of the outermost lane, or on it. 0 is none. */
  index: { count: 0 | 4 | 12 | 60; as: "tick" | "dot"; gap: number };
  /** A line across the lanes where they start. */
  start: boolean;
  /** A dot in the middle. */
  pin: boolean;
  /** `dial` is under everything, `moon` is inside the innermost lane. */
  plate: "none" | "dial" | "moon";
  /** Lines from the middle out through the lanes, as on a radar. */
  bearings: boolean;
}

export type Gait = "sweep" | "tick" | "step" | "stop-to-go";

export const EFFECTS = {
  // 1, eased: the tick has a shape, and the turn of the minute is not a cut.
  ease: 1,
  drain: 1,
  flyback: 1,
  breathe: 1,
  surge: 1,
  // 2, responsive: the tick has consequences.
  settle: 2,
  swell: 2,
  wake: 2,
  flash: 2,
  // 3, alive: one event, several answers.
  follow: 3,
  glow: 3,
  ripple: 3,
  kick: 3,
  flex: 3,
  cascade: 3,
  nod: 3,
  // 4, showy: something builds, and lets go.
  tension: 4,
  burst: 4,
  scatter: 4,
  collapse: 4,
  lap: 4,
  visitor: 4,
} as const;

export type EffectId = keyof typeof EFFECTS;

export interface Effect {
  id: EffectId;
  /** The rung it comes in at. */
  rung: number;
  /** How much of it. 1 is the middle of its range; what it scales is the effect's own. */
  gain: number;
  /** How long it takes, in seconds. */
  span: number;
}

export interface ReadoutSpec extends Spec {
  /** The viewBox's size. */
  box: [width: number, height: number];
  palette: Palette;
  layout: Layout;
  lanes: Record<Rank, Path>;
  marks: Record<Rank, Mark>;
  link: Link;
  furniture: Furniture;
  cap: "round" | "butt";
  /** `gradient` runs each rank's colour into the next one's. */
  paint: "flat" | "gradient";
  gait: Gait;
  effects: Effect[];
}

/** How far a bead reaches from its middle: along the path, and across it. For a size of 1. */
export const BEAD: Record<BeadShape, { along: number; across: number }> = {
  dot: { along: 0.5, across: 0.5 },
  ring: { along: 0.6, across: 0.6 },
  pill: { along: 1.1, across: 0.4 },
  bar: { along: 0.2, across: 1.05 },
  pointer: { along: 0.7, across: 0.6 },
  car: { along: 1, across: 0.55 },
};

/** How far a mark reaches to either side of its path, at rest. */
export function girth(mark: Mark): number {
  switch (mark.kind) {
    case "bead":
      return BEAD[mark.shape].across * mark.size;
    case "fill":
    case "comet":
      return Math.max(mark.width, mark.head) / 2;
    case "sector":
      return 0;
    case "hand":
    case "sweep":
      return Math.max(mark.width, mark.tip) / 2;
    case "cells":
      return Math.max(mark.width, mark.idle) / 2;
    case "gap":
      return mark.width / 2;
  }
}

/** How far a dial goes out past the marks on it. */
export const RIM = 7;

/** The most any effect may enlarge a mark. The room for it is left at the edges of the box. */
export const MOST = 1.6;

/** The same, with every effect that swells it at its height. */
export function reach(mark: Mark): number {
  switch (mark.kind) {
    case "bead":
      return girth(mark) * MOST;
    case "fill":
    case "comet":
      return Math.max((mark.width / 2) * 1.2, (mark.head / 2) * MOST);
    case "hand":
    case "sweep":
      return Math.max((mark.width / 2) * 1.2, (mark.tip / 2) * MOST);
    case "cells":
      return girth(mark) * 1.3;
    default:
      return girth(mark) * 1.2;
  }
}
