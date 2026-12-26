/**
 * The seven kept mirrors that are machines, each as a spec: the test of whether
 * the grammar here covers what it was read off. `generate("like:precession")`
 * is the first of them. Numbers are the mirror's own, scaled to this box.
 */
import { PALETTES } from "../skin.ts";
import type { Effect, EffectKind, MechanismSpec } from "./spec.ts";

const palette = (name: string) => PALETTES.find((p) => p.name === name)!;

const signature = (...kinds: [EffectKind, 2 | 3 | 4][]): Effect[] => [
  { kind: "ease", rung: 1, amount: 1 },
  ...kinds.map(([kind, rung]) => ({ kind, rung, amount: 1 })),
];

const preset = (
  name: string,
  rest: Pick<MechanismSpec, "machine" | "palette" | "effects"> & Partial<MechanismSpec>,
): MechanismSpec => ({
  system: "mechanism",
  version: 1,
  seed: `like:${name}`,
  juice: 3,
  traits: { machine: rest.machine.kind, like: name, palette: rest.palette.name },
  box: [200, 200],
  stroke: { base: 4, ratio: 1.6, cap: "round" },
  gait: "sweep",
  lead: 0.25,
  ...rest,
});

export const PRESETS: Record<string, MechanismSpec> = {
  precession: preset("precession", {
    palette: palette("deep"),
    machine: {
      kind: "chain",
      order: ["hour", "minute", "second"],
      lengths: [15.4, 23.8, 37.8],
      relative: true,
      arms: "line",
      joints: "ring",
      orbits: "dashed",
      tail: 0,
      framed: false,
    },
    stroke: { base: 3.6, ratio: 1.65, cap: "round" },
    effects: signature(["pulse", 2], ["glow", 3], ["wake", 3], ["flourish", 4], ["cascade", 4]),
  }),
  osculated: preset("osculated", {
    palette: { ...palette("bone"), minute: "#d8d7cf", second: "#f5f4eb" },
    machine: {
      kind: "rollers",
      track: "inside",
      rims: [82, 82, 82],
      radii: [41, 20.5, 10.25],
      disc: "glass",
      spokes: 1,
      marks: 12,
    },
    stroke: { base: 2.4, ratio: 1.1, cap: "round" },
    effects: signature(["pulse", 2], ["give", 3], ["ripple", 3], ["flourish", 4], ["burst", 4]),
  }),
  pendulum: preset("pendulum", {
    palette: palette("slate"),
    machine: {
      kind: "pendulum",
      hang: "hung",
      count: "escapement",
      swing: 18,
      rod: 137,
      bob: 14,
      weights: "pills",
      guide: "dashed",
    },
    stroke: { base: 5.4, ratio: 1.1, cap: "round" },
    effects: signature(["flex", 2], ["wake", 3], ["recoil", 3], ["cascade", 4], ["tension", 4]),
  }),
  metronome: preset("metronome", {
    palette: palette("slate"),
    machine: {
      kind: "bouncers",
      floor: "volley",
      radii: [17, 13.6, 10.2],
      height: 1,
      ball: "solid",
      leftward: false,
      prints: false,
      plumb: false,
    },
    effects: signature(["squash", 2], ["give", 3], ["ripple", 3], ["cascade", 4], ["tension", 4]),
  }),
  shadow: preset("shadow", {
    palette: palette("grey"),
    machine: {
      kind: "lamp",
      posts: "hands",
      orbit: 80,
      reach: [50, 76],
      field: 0,
      plate: "full",
      shadow: 1.38,
      soft: true,
      arm: true,
    },
    stroke: { base: 3.4, ratio: 1.05, cap: "butt" },
    effects: signature(["pulse", 2], ["glow", 3], ["give", 3], ["flourish", 4], ["tension", 4]),
  }),
  "hand-tips-zoom": preset("hand-tips-zoom", {
    palette: palette("zoom"),
    machine: {
      kind: "camera",
      view: "overlay",
      frame: "square",
      zoom: 3.7,
      across: false,
      down: false,
      drum: false,
    },
    stroke: { base: 8, ratio: 1.8, cap: "round" },
    effects: signature(["pulse", 2], ["give", 3], ["ripple", 3], ["flourish", 4], ["tension", 4]),
  }),
  "ufo-radar-ii": preset("ufo-radar-ii", {
    palette: palette("night"),
    box: [200, 200],
    machine: {
      kind: "recorder",
      record: "strip",
      charts: "both",
      tell: "moons",
      teeth: [3, 1],
      outside: false,
      pen: 1,
    },
    stroke: { base: 3.6, ratio: 1.5, cap: "round" },
    effects: signature(["pulse", 2], ["glow", 3], ["ripple", 3], ["cascade", 4], ["burst", 4]),
  }),
};
