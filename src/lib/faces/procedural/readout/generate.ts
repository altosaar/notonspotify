/**
 * From a seed to a spec.
 *
 * In the order a person would decide it: how the three are laid out, on what
 * shape, with what marks, what is between them, what is around them. Then the
 * sizes, which are not so much chosen as solved: the marks are given widths, the
 * gaps are given widths, and the lanes go where that puts them. A draw that
 * breaks a rule (see ./table.ts) is thrown away and drawn again.
 */
import type { Rng } from "../seed.ts";
import { rng, round } from "../seed.ts";
import { pickPalette, type Palette } from "../skin.ts";
import type { Juice, Rank } from "../types.ts";
import { dealEffects } from "./effects.ts";
import type { Path, Shape } from "./path.ts";
import { place } from "./layout.ts";
import { PRESETS } from "./presets.ts";
import {
  type BeadShape,
  type Furniture,
  type Gait,
  type Layout,
  type Link,
  type Mark,
  type ReadoutSpec,
} from "./spec.ts";
import {
  LAYOUTS,
  TABLE,
  faults,
  linkAllowed,
  markAllowed,
  type MarkSet,
  type Weighted,
} from "./table.ts";

/** How often the sizes are drawn again before the structure is given up on, and
 *  how many structures are tried. */
const SIZES = 40;
const STRUCTURES = 12;

export function generate(seed: string): ReadoutSpec {
  const like = seed.startsWith("like:") ? PRESETS[seed.slice(5)] : undefined;
  if (like) return structuredClone({ ...like, seed });

  const root = rng(seed);
  const palette = pickPalette(root.fork("palette"));
  // Decided once and not on every try, or whatever is easiest to fit would come
  // up most. The sizes are what gives.
  const layout = root.fork("layout").weighted(LAYOUTS);
  for (let i = 0; i < STRUCTURES; i++) {
    const structure = root.fork(`structure ${i}`);
    for (let k = 0; k < SIZES; k++) {
      const spec = draw(seed, structure, structure.fork(`sizes ${k}`), palette, layout);
      if (spec && faults(spec).length === 0) return spec;
    }
  }
  throw new Error(`readout ${seed}: nothing fits`);
}

const only = <T>(items: Weighted<T>, allowed: (item: T) => boolean) =>
  items.filter(([item]) => allowed(item));

function draw(
  seed: string,
  own: Rng,
  sizes: Rng,
  palette: Palette,
  layout: Layout,
): ReadoutSpec | null {
  const rules = TABLE[layout];
  const shape = own.fork("shape").weighted(rules.shapes);
  const closed = layout !== "split" && shape !== "arc" && shape !== "segment";
  const sets = only(rules.marks, (set) => set.every((kind) => markAllowed(kind, shape, closed)));
  const set = own.fork("marks").weighted(sets);
  const links = only(rules.links, (link) => linkAllowed(link, set, palette.dark));
  // Sectors side by side do not overlap, so there is nothing to blend.
  if (!links.length && layout !== "cluster") return null;
  const link = links.length ? own.fork("link").weighted(links) : "none";

  const cap = own.fork("cap").chance(0.68) ? "round" : "butt";
  const marks = makeMarks(own.fork("mark"), sizes.fork("marks"), layout, shape, set, link, cap);
  const furniture = furnish(own.fork("furniture"), layout, shape, set, link);
  const placed = place(own.fork("place"), sizes.fork("place"), layout, shape, marks, furniture);
  if (!placed) return null;

  const paints = set.every((kind) => kind === "fill" || kind === "comet" || kind === "sector");
  const paint =
    paints &&
    palette.dark &&
    own.fork("paint").chance(set[0] === "sector" ? 0.7 : layout === "split" ? 0.5 : 0.15)
      ? "gradient"
      : "flat";
  const still = set[2] === "sector" ? 1 : 3;
  const gait = own.fork("gait").weighted<Gait>([
    ["sweep", 4],
    ["tick", still + 1],
    ["step", set[2] === "cells" ? 2 : 1],
    ["stop-to-go", closed && set[2] !== "cells" ? 1 : 0],
  ]);

  const bare = {
    system: "readout",
    version: 1,
    seed,
    juice: rng(seed)
      .fork("juice")
      .weighted<Juice>([
        [0, 1],
        [1, 3],
        [2, 4],
        [3, 3],
        [4, 1],
      ]),
    traits: {
      layout: placed.arrangement,
      path: nameOf(placed.lanes.second),
      mark: markName(marks),
      ...(link === "none" ? {} : { link }),
      ...furnitureName(furniture),
      gait,
      palette: palette.name,
    } as Record<string, string>,
    box: placed.box,
    palette,
    layout,
    lanes: placed.lanes,
    marks,
    link,
    furniture,
    cap,
    paint,
    gait,
  } satisfies Omit<ReadoutSpec, "effects">;
  return tidy({ ...bare, effects: dealEffects(own.fork("effects"), bare) });
}

/** Every float short enough to read, and the same after a trip through JSON. */
function tidy<T>(value: T): T {
  if (typeof value === "number") return round(value, 4) as T;
  if (Array.isArray(value)) return value.map(tidy) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, tidy(v)])) as T;
  return value;
}

// ── Names, for the caption ──

const SIDES = ["", "", "", "triangle", "square", "pentagon", "hexagon", "heptagon", "octagon"];
function nameOf(path: Path): string {
  if (path.shape === "polygon")
    return path.sides === 4 && !path.flat ? "diamond" : SIDES[path.sides]!;
  if (path.shape === "arc") return `${path.sweep}° arc`;
  return path.shape;
}
function markName({ hour, second }: Record<Rank, Mark>): string {
  const name = (mark: Mark) =>
    mark.kind === "bead" ? mark.shape : mark.kind === "cells" ? `${mark.cell} cells` : mark.kind;
  return hour.kind === second.kind ? name(hour) : `${name(hour)} + ${name(second)}`;
}
function furnitureName(furniture: Furniture): Record<string, string> {
  const { rail, index, start, plate, bearings } = furniture;
  const names = [
    rail === "none" ? "" : rail,
    index.count ? `${index.count} ${index.as}s` : "",
    start ? "start line" : "",
    plate === "none" ? "" : plate,
    bearings ? "bearings" : "",
  ].filter(Boolean);
  return names.length ? { furniture: names.join(", ") } : {};
}

// ── The marks and their sizes ──

function makeMarks(
  own: Rng,
  sizes: Rng,
  layout: Layout,
  shape: Shape,
  set: MarkSet,
  link: Link,
  cap: "round" | "butt",
): Record<Rank, Mark> {
  const nested = layout === "concentric";
  const fills = set[0] === "fill";
  // Rank by width. Fills that lie beside each other may be nearly alike, as
  // eclipse's are: which lane they are in already says which is which.
  const ratio = nested && fills ? sizes.range(1, 1.35) : sizes.range(1.3, 1.65);
  const base = {
    concentric: sizes.range(6, 13),
    shared: sizes.range(5, 8),
    split: sizes.range(5, 12),
    stack: sizes.range(9, 15),
    cluster: sizes.range(8, 13),
  }[layout];
  const width: Record<Rank, number> = {
    hour: base,
    minute: base / ratio,
    second: Math.max(2.2, base / (ratio * ratio)),
  };
  // Beads want more size than a stroke has width, to be found at a glance.
  // More again where there is nothing else on the face to look at.
  const heft = sizes.range(12, 17) * (layout === "split" || layout === "stack" ? 1.25 : 1);
  const step = sizes.range(1.3, 1.5);
  const bead: Record<Rank, number> = {
    hour: heft,
    minute: heft / step,
    second: Math.max(6, heft / (step * step)),
  };
  const shapeOfBead = own.weighted<BeadShape>([
    ["dot", 6],
    ["ring", 2],
    ["pill", 3],
    ["bar", nested ? 2 : 0],
    ["pointer", nested ? 2 : 0],
    ["car", shape === "stadium" ? 5 : 0],
  ]);
  // The hull is between points, and a dot is the one that is a point.
  const beadShape = link === "none" ? shapeOfBead : own.chance(0.75) ? "dot" : "ring";
  const cell = own.weighted<"tick" | "dot" | "block">([
    ["tick", 4],
    ["dot", layout === "cluster" ? 0 : 2],
    ["block", 3],
  ]);
  const tall = layout === "stack" ? sizes.range(16, 26) : sizes.range(9, 16);
  const grow = own.chance(0.6) ? sizes.range(0.45, 0.7) : 1;
  const head = own.chance(0.35);
  const tail = sizes.range(0.16, 0.4);
  const tipped = own.chance(0.4);
  const tailed = own.pick([0, 0, -0.18, 0.3]);
  const notch = sizes.range(0.035, 0.06);
  const wake = sizes.range(0.09, 0.22);

  const make = (rank: Rank, kind: Mark["kind"]): Mark => {
    switch (kind) {
      case "bead":
        return { kind, shape: beadShape, size: bead[rank] };
      case "fill":
        return {
          kind,
          width: width[rank],
          // A head is worth having only where it is wider than its line.
          head: head && cap === "round" ? Math.max(width[rank] * 1.6, 5) : 0,
        };
      case "comet":
        return {
          kind,
          width: Math.max(3, width[rank]),
          length: tail,
          head: Math.max(6, width[rank] * 1.35),
        };
      case "sector":
        return { kind, opacity: { hour: 0.95, minute: 0.8, second: 0.55 }[rank] };
      case "hand": {
        const w = { hour: 6, minute: 4, second: 1.8 }[rank] * (base / 6.5);
        return {
          kind,
          width: Math.max(1.4, w),
          inner: tailed,
          tip: tipped ? Math.max(5, w * 2.1) : 0,
        };
      }
      case "sweep":
        return { kind, width: 1.4, wake, tip: 6 };
      case "cells": {
        const w = (cell === "dot" ? 0.4 : 1) * tall * { hour: 1, minute: 0.82, second: 0.68 }[rank];
        return {
          kind,
          cell,
          count: rank === "hour" ? 12 : 60,
          width: w,
          idle: Math.max(1, w * (cell === "dot" ? 0.6 : grow)),
        };
      }
      case "gap":
        return { kind, width: width[rank], notch };
    }
  };
  return {
    hour: make("hour", set[0]),
    minute: make("minute", set[1]),
    second: make("second", set[2]),
  };
}

function furnish(own: Rng, layout: Layout, shape: Shape, set: MarkSet, link: Link): Furniture {
  const second = set[2];
  const pointed = second === "bead" || second === "comet";
  const round_ = shape === "circle" || shape === "arc";
  const rail = own.weighted<Furniture["rail"]>(
    second === "sector"
      ? [
          ["none", layout === "cluster" ? 0 : 3],
          ["hairline", 1],
        ]
      : second === "hand" || set[0] === "hand"
        ? [
            ["none", 2],
            ["hairline", 3],
          ]
        : second === "sweep"
          ? [["hairline", 1]]
          : pointed
            ? [
                ["hairline", 4],
                ["band", layout === "shared" ? 1 : 3],
              ]
            : [
                ["band", 5],
                ["hairline", 3],
                // Only under something that covers it as it goes. A bead on a
                // dashed line is two faint things.
                ["dashed", 1],
              ],
  );
  const celled = set.includes("cells");
  const wantsIndex = own.chance(set[0] === "hand" ? 0.6 : 0.24);
  const indexed =
    wantsIndex && !celled && round_ && (layout === "concentric" || layout === "shared");
  const gauge = shape === "arc";
  const bearings = second === "sweep" && own.chance(0.6);
  const plate = own.weighted<Furniture["plate"]>([
    ["none", 6],
    ["dial", !gauge && (layout === "shared" || second === "sweep") ? 4 : 0],
    ["moon", layout === "concentric" && !gauge && set[0] === "fill" ? 3 : 0],
  ]);
  return {
    rail,
    index: {
      count: indexed
        ? own.weighted([
            [12, 4],
            [4, 1],
            [60, 2],
          ] as const)
        : 0,
      as: own.chance(0.6) ? "tick" : "dot",
      gap: 4,
    },
    start:
      layout === "concentric" &&
      !celled &&
      !indexed &&
      link === "none" &&
      second === "bead" &&
      own.chance(0.4),
    pin: set.includes("hand") || second === "sweep" || link === "spokes",
    plate,
    bearings,
  };
}
