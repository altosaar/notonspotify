/** What a machine's file exports, and what it is given to draw with. */
import { el } from "../mount.ts";
import type { Rng } from "../seed.ts";
import type { Palette } from "../skin.ts";
import type { Rank } from "../types.ts";
import type { Body } from "./effects.ts";
import type { Now } from "./now.ts";
import type { EffectKind, Gait, Machine, MechanismSpec } from "./spec.ts";

export interface Bench {
  spec: MechanismSpec;
  palette: Palette;
  /** The stroke each rank is drawn with. */
  stroke: Record<Rank, number>;
  /** How much of an effect is on. */
  on(kind: EffectKind): number;
  id(name: string): string;
  /** Under the effects: rims, rails, floors. */
  back: SVGGElement;
  /** Over them: bodies. */
  front: SVGGElement;
  /** Half the box, less its margin. */
  half: [x: number, y: number];
}

export interface Drawn {
  paint(now: Now): void;
  /** Where the second's body is. Pure, and asked about the past as well. */
  body(now: Now): Body;
}

export interface Template<M extends Machine> {
  /** The machine, from its own stream, and the box it wants. */
  deal(rng: Rng): { machine: M; box: [number, number] };
  /** The choices a person would name. */
  traits(machine: M): Record<string, string>;
  /** Which gaits suit it, and how often. */
  gaits: readonly (readonly [Gait, number])[];
  /** What it can be dealt on each rung past the first. */
  menu: Record<2 | 3 | 4, readonly EffectKind[]>;
  /** How many seconds of its past a wake is. */
  span(machine: M, spec: MechanismSpec): number;
  draw(machine: M, bench: Bench): Drawn;
}

export const RANK_AT: Record<Rank, 0 | 1 | 2> = { hour: 0, minute: 1, second: 2 };

/** A hairline: something that constrains a body and is not one. */
export const hairline = (palette: Palette, width = 0.8) => ({
  fill: "none",
  stroke: palette.line,
  "stroke-width": width,
});

export const group = (...children: Element[]) => {
  const g = el("g");
  g.append(...children);
  return g;
};

/** The gaits of anything that turns. */
export const TURNING = [
  ["sweep", 4],
  ["tick", 5],
  ["glide", 1.5],
  ["stop-to-go", 1],
] as const;
/** And a wake for one: a moment of a tick, several seconds of a sweep. */
export const turningSpan = (spec: MechanismSpec) => (spec.gait === "tick" ? 1 : 4);
