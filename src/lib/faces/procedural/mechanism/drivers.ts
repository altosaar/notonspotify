/**
 * From a phase to a pose. Everything a machine here does is one of these.
 *
 * They are pure, and they know nothing of drawing, of ranks or of rungs: a
 * number goes in and a position comes out. Angles are clockwise from twelve and
 * y goes down the page, as it does in SVG.
 */
import { TAU, lerp } from "../motion.ts";

export type Point = [x: number, y: number];

/** The point `length` away from `from`, at `angle` clockwise from twelve. */
export const polar = (angle: number, length: number, from: Point = [0, 0]): Point => [
  from[0] + Math.sin(angle) * length,
  from[1] - Math.cos(angle) * length,
];

/** Once round. */
export const turn = (phase: number) => phase * TAU;

/**
 * Which side a pendulum is on, -1 to 1: at the end of its swing on every beat
 * and at the other end on the next. Harmonic as a real one is, or joined by
 * straight lines.
 */
export function swing(n: number, f: number, harmonic: boolean): number {
  const from = n % 2 === 0 ? 1 : -1;
  return harmonic ? from * Math.cos(Math.PI * f) : from * (1 - 2 * f);
}

/** The height of a hop, 0 to 1 to 0: under gravity, or up and down at one speed. */
export const hop = (f: number, gravity: boolean) =>
  gravity ? 4 * f * (1 - f) : 1 - Math.abs(2 * f - 1);

/**
 * Floor to ceiling on one beat and back to the floor on the next, 0 to 1. Under
 * gravity it slows on the way up and gathers on the way down.
 */
export function volley(n: number, f: number, gravity: boolean): number {
  if (n % 2 === 0) return gravity ? 1 - (1 - f) ** 2 : f;
  return gravity ? 1 - f * f : 1 - f;
}

/**
 * A disc of radius `r` rolling on a rim of radius `R` without slipping. `orbit`
 * is where its centre goes round, `spin` how many turns it makes on itself in
 * one orbit: against the way it is going inside the rim, with it outside.
 */
export const roll = (R: number, r: number, outside = false) =>
  outside ? { orbit: R + r, spin: (R + r) / r } : { orbit: R - r, spin: -(R - r) / r };

/**
 * How far out a crank of radius `r` has pushed a slider on a rod of length `l`,
 * measured from the crank's centre: l + r at 0, l - r half a turn on.
 */
export const slider = (angle: number, r: number, l: number) =>
  r * Math.cos(angle) + Math.sqrt(l * l - (r * Math.sin(angle)) ** 2);

/** A number to put in an attribute: short, and never "-0". */
export const f = (x: number) => String(Math.round(x * 1000) / 1000 + 0);

export const mix = (a: Point, b: Point, t: number): Point => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
];

/** A path through points. */
export const through = (points: readonly Point[], close = false) =>
  points.map(([x, y], i) => `${i ? "L" : "M"}${f(x)} ${f(y)}`).join("") + (close ? "Z" : "");
