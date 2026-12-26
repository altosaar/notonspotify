/**
 * Faces grown here and not copied: the systems, and getting from a spec back to
 * the face it draws.
 *
 * Next door, ../clocksdev is forty clocks other people drew, mirrored. This is
 * the other way to have more clocks than tracks: a generator, read off what the
 * kept mirrors have in common. Nothing on the live site wears one yet — they
 * are looked at and kept from /procedural on the dev server, and what is kept
 * goes to `kept.json` at the root.
 *
 * Adding a system is a directory with a default export and one line here.
 */
import type { Face } from "../kit.ts";
import mechanism from "./mechanism/index.ts";
import readout from "./readout/index.ts";
import type { Juice, Spec, System } from "./types.ts";

export const SYSTEMS: System[] = [readout, mechanism];

export const systemOf = (id: string): System | undefined =>
  SYSTEMS.find((system) => system.id === id);

/** The face a spec draws, whichever system grew it. */
export function faceOf(spec: Spec): Face {
  const system = systemOf(spec.system);
  if (!system) throw new Error(`no system called "${spec.system}"`);
  return system.build(spec);
}

/** The same face on another rung of the ladder. */
export const withJuice = <S extends Spec>(spec: S, juice: Juice): S => ({ ...spec, juice });

/** What a kept face is filed under. */
export const keyOf = (spec: Pick<Spec, "system" | "seed">) => `${spec.system}:${spec.seed}`;

export { JUICE_NAMES } from "./types.ts";
export type { Juice, Rank, Spec, System } from "./types.ts";
