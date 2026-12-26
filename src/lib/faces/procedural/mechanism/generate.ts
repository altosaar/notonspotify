/** Every choice, from a seed. Each part is dealt from a stream of its own. */
import { rng, round, type Rng } from "../seed.ts";
import { pickPalette, type Palette } from "../skin.ts";
import type { Juice } from "../types.ts";
import { PRESETS } from "./presets.ts";
import type { Effect, EffectKind, Gait, Machine, MechanismSpec } from "./spec.ts";
import { templateOf } from "./templates.ts";

/** How often each machine comes up. */
export const WEIGHTS: readonly (readonly [Machine["kind"], number])[] = [
  ["chain", 3],
  ["rollers", 3],
  ["bouncers", 2.6],
  ["camera", 2.6],
  ["recorder", 2.6],
  ["pendulum", 2.4],
  ["lamp", 2.2],
  ["crank", 1.8],
];

/** What needs something else to happen before it shows. */
const NEEDS_TICK: readonly EffectKind[] = ["settle", "flex", "stumble", "wobble"];

/**
 * A face's own signature: one or two answers on the second rung, two each on
 * the third and fourth, off its machine's menu, and none of them twice.
 */
export function dealEffects(
  r: Rng,
  menu: Record<2 | 3 | 4, readonly EffectKind[]>,
  gait: Gait,
  kind: Machine["kind"],
): Effect[] {
  const effects: Effect[] = [{ kind: "ease", rung: 1, amount: 1 }];
  const ticks = gait === "tick" || kind === "pendulum" || kind === "bouncers";
  for (const rung of [2, 3, 4] as const) {
    const free = r
      .shuffle(menu[rung])
      .filter((effect) => !effects.some((e) => e.kind === effect))
      .filter((effect) => ticks || !NEEDS_TICK.includes(effect));
    const count = rung === 2 ? r.int(1, 2) : 2;
    for (const effect of free.slice(0, count))
      effects.push({ kind: effect, rung, amount: round(r.range(0.75, 1.25), 2) });
  }
  return effects;
}

/** The palettes whose three ranks are three colours, or near it. */
const COLOURED = ["zoom", "neon", "dusk", "night"];

/**
 * A palette the machine can be read in. A lamp has to be lighter than what it
 * lights, and three dials laid over each other are told apart by colour alone.
 */
function paletteFor(r: Rng, machine: Machine): Palette {
  const suits = ({ name }: Palette) =>
    machine.kind === "lamp"
      ? name !== "paper"
      : machine.kind === "camera" && machine.view === "overlay"
        ? COLOURED.includes(name)
        : true;
  let palette = pickPalette(r);
  while (!suits(palette)) palette = pickPalette(r);
  return palette;
}

export function generate(seed: string): MechanismSpec {
  const like = seed.startsWith("like:") ? PRESETS[seed.slice(5)] : undefined;
  if (like) return { ...structuredClone(like), seed };

  const root = rng(seed);
  const kind = root.fork("machine").weighted(WEIGHTS);
  const template = templateOf(kind);
  const { machine, box } = template.deal(root.fork(kind));
  const palette = paletteFor(root.fork("palette"), machine);
  const motion = root.fork("motion");
  const gait = motion.weighted(template.gaits);
  const line = root.fork("stroke");

  return {
    system: "mechanism",
    version: 1,
    seed,
    juice: root.fork("juice").weighted<Juice>([
      [0, 1],
      [1, 3],
      [2, 4],
      [3, 3],
      [4, 1.2],
    ]),
    traits: {
      ...template.traits(machine),
      ...(template.gaits.length > 1 ? { gait } : {}),
      palette: palette.name,
    },
    box,
    palette,
    machine,
    stroke: {
      base: round(line.range(3.8, 6.2), 1),
      ratio: round(line.range(1.4, 1.75), 2),
      cap: line.chance(0.75) ? "round" : "butt",
    },
    gait,
    lead: round(motion.range(0.14, 0.34), 2),
    effects: dealEffects(root.fork("effects"), template.menu, gait, kind),
  };
}
