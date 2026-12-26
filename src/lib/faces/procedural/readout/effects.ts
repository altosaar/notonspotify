/**
 * Which effects a face may be dealt, and dealing them.
 *
 * Every effect has one rung (see EFFECTS in ./spec.ts) and a test of whether it
 * has anything to act on: there is no hull to flex on a face without a hull. Two
 * of the first rung are not dealt but always there, since without them the turn of
 * the minute is a cut. The rest are a signature, one or two to a rung.
 */
import type { Rng } from "../seed.ts";
import { round } from "../seed.ts";
import { isOpen } from "./path.ts";
import { EFFECTS, type Effect, type EffectId, type ReadoutSpec } from "./spec.ts";

type Bare = Omit<ReadoutSpec, "effects">;

const kind = (spec: Bare) => spec.marks.second.kind;
const still = (spec: Bare) => spec.gait === "tick" || spec.gait === "step";
const trails = (spec: Bare) => ["fill", "sector", "cells", "comet"].includes(kind(spec));
const headed = (spec: Bare) => {
  const mark = spec.marks.second;
  return (
    mark.kind === "bead" || ("head" in mark && mark.head > 0) || ("tip" in mark && mark.tip > 0)
  );
};

interface Deal {
  /** How long it takes, in seconds: never past the next beat. */
  span: readonly [number, number];
  weight: number;
  fits(spec: Bare): boolean;
  always?: true;
}

export const DEALS: Record<EffectId, Deal> = {
  ease: { span: [0.14, 0.3], weight: 1, always: true, fits: (s) => s.gait === "tick" },
  drain: { span: [0.45, 0.7], weight: 1, always: true, fits: trails },
  flyback: {
    span: [0.4, 0.6],
    weight: 1,
    always: true,
    fits: (s) => !trails(s) && isOpen(s.lanes.second),
  },
  breathe: { span: [1, 1], weight: 2, fits: (s) => headed(s) || kind(s) === "gap" },
  surge: { span: [1, 1], weight: 3, fits: (s) => !still(s) && kind(s) !== "cells" },

  settle: { span: [0.4, 0.7], weight: 4, fits: (s) => still(s) && kind(s) !== "cells" },
  swell: { span: [0.3, 0.6], weight: 4, fits: (s) => !["sector", "cells"].includes(kind(s)) },
  wake: {
    span: [0.35, 0.7],
    weight: 3,
    fits: (s) => ["bead", "hand"].includes(kind(s)),
  },
  flash: {
    span: [0.35, 0.8],
    weight: 3,
    fits: (s) => ["cells", "sector"].includes(kind(s)) || s.furniture.index.count > 0,
  },

  follow: {
    span: [0.5, 0.8],
    weight: 3,
    fits: (s) => still(s) && s.marks.minute.kind !== "cells",
  },
  glow: { span: [0.6, 0.85], weight: 3, fits: (s) => s.palette.dark },
  ripple: { span: [0.6, 0.95], weight: 2, fits: (s) => kind(s) !== "sector" },
  kick: { span: [0.6, 0.9], weight: 2, fits: (s) => s.marks.minute.kind !== "cells" },
  flex: { span: [0.5, 0.85], weight: 6, fits: (s) => s.link === "hull" || s.link === "chords" },
  cascade: {
    span: [0.4, 0.65],
    weight: 3, // A light along a lane would show in a notch, and between cells.
    fits: (s) => s.palette.dark && s.link !== "blend" && !["gap", "cells"].includes(kind(s)),
  },

  // Not with a link: its ends would come off the marks.
  nod: { span: [0.45, 0.7], weight: 3, fits: (s) => s.link === "none" && s.layout !== "split" },

  tension: { span: [1, 1], weight: 3, fits: (s) => still(s) || headed(s) },
  burst: { span: [0.75, 0.98], weight: 3, fits: () => true },
  scatter: { span: [0.6, 0.85], weight: 9, fits: (s) => kind(s) === "cells" },
  collapse: { span: [0.7, 0.95], weight: 3, fits: (s) => !isOpen(s.lanes.second) },
  lap: { span: [0.75, 0.98], weight: 3, fits: () => true },
  visitor: { span: [1, 1], weight: 2, fits: (s) => s.palette.dark },
};

const ids = Object.keys(DEALS) as EffectId[];

export function dealEffects(rng: Rng, spec: Bare): Effect[] {
  const out: Effect[] = [];
  const deal = (id: EffectId) => {
    // A stream each, so a new effect in the list does not change the old ones.
    const own = rng.fork(id);
    out.push({
      id,
      rung: EFFECTS[id],
      gain: round(own.range(0.75, 1.3), 2),
      span: round(own.range(...DEALS[id].span), 2),
    });
  };
  for (const rung of [1, 2, 3, 4]) {
    const here = ids.filter((id) => EFFECTS[id] === rung && DEALS[id].fits(spec));
    for (const id of here) if (DEALS[id].always) deal(id);
    let menu = here.filter((id) => !DEALS[id].always);
    const own = rng.fork(`rung ${rung}`);
    // The first rung mostly has its own already. Two on the others, so that one
    // event has more than one answer.
    const extra = own.chance(0.6) || menu.length === here.length;
    const count = rung === 1 ? (extra ? 1 : 0) : 2;
    for (let i = 0; i < count && menu.length; i++) {
      const id = own.weighted(menu.map((one) => [one, DEALS[one].weight] as const));
      deal(id);
      menu = menu.filter((one) => one !== id);
    }
  }
  return out;
}
