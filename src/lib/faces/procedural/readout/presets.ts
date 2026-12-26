/**
 * The seven kept mirrors this system was read off, as points in it.
 *
 * Written by hand, off each one's own numbers. They are the test of the grammar:
 * if a mirror that is only a mark riding a path at three ranks cannot be said
 * here, something is missing. `generate("like:eclipse")` gives them back, and the
 * README says where each one falls short of the original.
 */
import { PALETTES, type Palette } from "../skin.ts";
import type { Juice } from "../types.ts";
import type { Path } from "./path.ts";
import { EFFECTS, type EffectId, type Furniture, type ReadoutSpec } from "./spec.ts";

const palette = (name: string): Palette => PALETTES.find((one) => one.name === name)!;

const bare: Furniture = {
  rail: "none",
  index: { count: 0, as: "tick", gap: 4 },
  start: false,
  pin: false,
  plate: "none",
  bearings: false,
};

/** An effect at the middle of its range. */
const effects = (spans: Partial<Record<EffectId, number>>) =>
  (Object.entries(spans) as [EffectId, number][])
    .map(([id, span]) => ({ id, rung: EFFECTS[id], gain: 1, span }))
    .sort((a, b) => a.rung - b.rung);

type Sketch = Omit<ReadoutSpec, "system" | "version" | "seed" | "juice"> & { juice?: Juice };
const like = (name: string, sketch: Sketch): [string, ReadoutSpec] => [
  name,
  {
    system: "readout",
    version: 1,
    seed: `like:${name}`,
    juice: 1,
    ...sketch,
    traits: { like: name, ...sketch.traits },
  },
];

const ringOf = (r: number): Path => ({ shape: "circle", x: 100, y: 100, r });
const side = (span: [number, number]): Path => ({
  shape: "polygon",
  x: 100,
  y: 112,
  r: 77,
  sides: 3,
  corner: 0,
  flat: false,
  // Down the left side first, as tria goes.
  reverse: true,
  span,
});
const lane = (w: number, h: number, corner: number): Path => ({
  shape: "stadium",
  x: 110,
  y: 75,
  w,
  h,
  corner,
});
const row = (y: number): Path => ({ shape: "segment", x1: 16, y1: y, x2: 184, y2: y });

export const PRESETS: Record<string, ReadoutSpec> = Object.fromEntries([
  like("eclipse", {
    traits: { layout: "concentric, hour out", mark: "fill" },
    box: [200, 200],
    palette: palette("slate"),
    layout: "concentric",
    lanes: { hour: ringOf(84), minute: ringOf(67), second: ringOf(50) },
    marks: {
      hour: { kind: "fill", width: 8, head: 0 },
      minute: { kind: "fill", width: 8, head: 0 },
      second: { kind: "fill", width: 8, head: 0 },
    },
    link: "none",
    furniture: { ...bare, rail: "band", plate: "moon" },
    cap: "round",
    paint: "flat",
    gait: "sweep",
    effects: effects({ drain: 0.6, swell: 0.45, glow: 0.8, kick: 0.8, burst: 0.9, collapse: 0.9 }),
  }),
  like("chromatic", {
    traits: { layout: "concentric, second out", mark: "sector", link: "blend" },
    box: [200, 200],
    palette: { ...palette("dusk"), hour: "#ff7e91", minute: "#ae5793", second: "#2739d3" },
    layout: "concentric",
    lanes: { hour: ringOf(41), minute: ringOf(68), second: ringOf(88) },
    marks: {
      hour: { kind: "sector", opacity: 0.86 },
      minute: { kind: "sector", opacity: 0.9 },
      second: { kind: "sector", opacity: 0.4 },
    },
    link: "blend",
    furniture: { ...bare, pin: true },
    cap: "round",
    paint: "gradient",
    gait: "sweep",
    effects: effects({ drain: 0.6, surge: 1, kick: 0.8, glow: 0.8, collapse: 0.9 }),
  }),
  like("tria", {
    traits: { layout: "split", mark: "fill", paint: "gradient" },
    box: [200, 200],
    palette: { ...palette("neon"), hour: "#f1ffad", minute: "#ff755f", second: "#a86dff" },
    layout: "split",
    lanes: { hour: side([0, 1 / 3]), minute: side([1 / 3, 2 / 3]), second: side([2 / 3, 1]) },
    marks: {
      hour: { kind: "fill", width: 5, head: 0 },
      minute: { kind: "fill", width: 3.4, head: 0 },
      second: { kind: "fill", width: 1.8, head: 2.6 },
    },
    link: "none",
    furniture: { ...bare, rail: "hairline" },
    cap: "round",
    paint: "gradient",
    gait: "sweep",
    effects: effects({ drain: 0.6, swell: 0.4, glow: 0.8, cascade: 0.6, burst: 0.9 }),
  }),
  like("isochron", {
    traits: { layout: "shared", mark: "dot", link: "hull" },
    box: [200, 200],
    palette: palette("slate"),
    layout: "shared",
    lanes: { hour: ringOf(74), minute: ringOf(74), second: ringOf(74) },
    marks: {
      hour: { kind: "bead", shape: "dot", size: 13 },
      minute: { kind: "bead", shape: "dot", size: 9.5 },
      second: { kind: "bead", shape: "dot", size: 6.5 },
    },
    link: "hull",
    furniture: { ...bare, plate: "dial" },
    cap: "round",
    paint: "flat",
    gait: "sweep",
    effects: effects({ surge: 1, swell: 0.45, flex: 0.7, ripple: 0.8, burst: 0.9, tension: 1 }),
  }),
  like("photo-phinish", {
    traits: { layout: "concentric, hour out", mark: "car" },
    box: [220, 150],
    palette: palette("slate"),
    layout: "concentric",
    lanes: { hour: lane(188, 118, 42), minute: lane(156, 86, 31), second: lane(124, 54, 21) },
    marks: {
      hour: { kind: "bead", shape: "car", size: 11.5 },
      minute: { kind: "bead", shape: "car", size: 10 },
      second: { kind: "bead", shape: "car", size: 9 },
    },
    link: "none",
    furniture: { ...bare, rail: "band", start: true },
    cap: "round",
    paint: "flat",
    gait: "sweep",
    effects: effects({ surge: 1, wake: 0.6, swell: 0.4, kick: 0.8, glow: 0.8, burst: 0.9 }),
  }),
  like("ufo-radar-ii-2", {
    traits: { layout: "concentric, second out", mark: "dot + sweep" },
    juice: 4,
    box: [200, 200],
    palette: palette("scope"),
    layout: "concentric",
    lanes: { hour: ringOf(38), minute: ringOf(60), second: ringOf(82) },
    marks: {
      hour: { kind: "bead", shape: "dot", size: 7 },
      minute: { kind: "bead", shape: "dot", size: 6 },
      second: { kind: "sweep", width: 1.2, wake: 0.07, tip: 5 },
    },
    link: "none",
    furniture: { ...bare, rail: "hairline", plate: "dial", bearings: true, pin: true },
    cap: "round",
    paint: "flat",
    gait: "sweep",
    effects: effects({ breathe: 1, swell: 0.5, glow: 0.8, ripple: 0.9, visitor: 1 }),
  }),
  like("bar-chart", {
    traits: { layout: "rows", mark: "block cells" },
    box: [200, 200],
    // The signal red is on the hour there. Here it is on what moves.
    palette: palette("paper"),
    layout: "stack",
    lanes: { hour: row(48), minute: row(100), second: row(152) },
    marks: {
      hour: { kind: "cells", count: 12, cell: "block", width: 17, idle: 10 },
      minute: { kind: "cells", count: 60, cell: "block", width: 17, idle: 10 },
      second: { kind: "cells", count: 60, cell: "block", width: 17, idle: 10 },
    },
    link: "none",
    furniture: bare,
    cap: "butt",
    paint: "flat",
    gait: "step",
    effects: effects({ drain: 0.6, flash: 0.5, ripple: 0.8, scatter: 0.8, burst: 0.9 }),
  }),
]);
