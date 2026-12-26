/**
 * What goes with what.
 *
 * Every choice the generator makes is out of one of these lists, with how often
 * it comes up, and `faults` reads the same lists back over a finished spec, along
 * with the arithmetic nobody can put in a list: whether two lanes touch, whether
 * anything is too thin to see or leaves the box. The generator draws again until
 * there is nothing to complain of.
 */
import { RANKS } from "../skin.ts";
import type { Rank } from "../types.ts";
import { curveOf, inradius, inset, isOpen, type Shape } from "./path.ts";
import {
  RIM,
  girth,
  reach,
  type Furniture,
  type Layout,
  type Link,
  type MarkKind,
  type ReadoutSpec,
} from "./spec.ts";

export type Weighted<T> = readonly (readonly [item: T, weight: number])[];

export const LAYOUTS: Weighted<Layout> = [
  ["concentric", 40],
  ["shared", 20],
  ["split", 17],
  ["stack", 11],
  ["cluster", 12],
];

/** The three marks, hour first. Mostly one kind; sometimes two and one. */
export type MarkSet = readonly [hour: MarkKind, minute: MarkKind, second: MarkKind];

const all = (kind: MarkKind): MarkSet => [kind, kind, kind];
const FILLS = all("fill");
const BEADS = all("bead");
const CELLS = all("cells");
const HANDS = all("hand");
const SECTORS = all("sector");
const GAPS = all("gap");
const FILLS_BEAD: MarkSet = ["fill", "fill", "bead"];
const FILLS_COMET: MarkSet = ["fill", "fill", "comet"];
const FILLS_CELLS: MarkSet = ["fill", "fill", "cells"];
const BEADS_COMET: MarkSet = ["bead", "bead", "comet"];
const BEADS_CELLS: MarkSet = ["bead", "bead", "cells"];
const BEADS_SWEEP: MarkSet = ["bead", "bead", "sweep"];
const HANDS_BEAD: MarkSet = ["hand", "hand", "bead"];
const HANDS_CELLS: MarkSet = ["hand", "hand", "cells"];

interface Rules {
  shapes: Weighted<Shape>;
  marks: Weighted<MarkSet>;
  links: Weighted<Link>;
}

export const TABLE: Record<Layout, Rules> = {
  concentric: {
    shapes: [
      ["circle", 9],
      ["squircle", 4],
      ["polygon", 6],
      ["stadium", 4],
      ["arc", 5],
    ],
    marks: [
      [FILLS, 8],
      [BEADS, 4],
      [CELLS, 3],
      [GAPS, 3],
      [SECTORS, 4],
      [FILLS_BEAD, 3],
      [FILLS_COMET, 4],
      [FILLS_CELLS, 3],
      [BEADS_COMET, 3],
      [BEADS_SWEEP, 9],
    ],
    links: [
      ["none", 6],
      ["hull", 2],
      ["chords", 1],
      ["spokes", 1],
      ["blend", 2],
    ],
  },
  shared: {
    shapes: [
      ["circle", 6],
      ["squircle", 4],
      ["polygon", 6],
      ["stadium", 3],
      ["arc", 4],
    ],
    marks: [
      [BEADS, 7],
      [HANDS, 4],
      [BEADS_COMET, 3],
      [BEADS_CELLS, 3],
      [HANDS_BEAD, 3],
      [HANDS_CELLS, 3],
    ],
    links: [
      ["none", 3],
      ["hull", 5],
      ["chords", 2],
      ["spokes", 2],
    ],
  },
  split: {
    shapes: [
      ["polygon", 9],
      ["circle", 5],
      ["squircle", 2],
      ["arc", 3],
    ],
    marks: [
      [FILLS, 8],
      [BEADS, 3],
      [CELLS, 4],
      [FILLS_BEAD, 2],
      [FILLS_COMET, 2],
    ],
    links: [
      ["none", 5],
      ["hull", 2],
    ],
  },
  stack: {
    shapes: [["segment", 1]],
    marks: [
      [FILLS, 5],
      [CELLS, 5],
      [BEADS, 3],
      [FILLS_CELLS, 2],
      [FILLS_COMET, 2],
    ],
    links: [
      ["none", 5],
      ["chords", 2],
    ],
  },
  cluster: {
    shapes: [
      ["circle", 7],
      ["squircle", 3],
      ["polygon", 4],
    ],
    marks: [
      [FILLS, 6],
      // No beads and no hands: in a dial this small one is a speck, the other a scratch.
      [SECTORS, 4],
      [CELLS, 3],
      [GAPS, 3],
      [FILLS_COMET, 2],
    ],
    links: [["none", 1]],
  },
};

/** What a mark asks of the path it is on. */
const NEEDS: Partial<Record<MarkKind, (shape: Shape, closed: boolean) => boolean>> = {
  // A wedge or a line has to come from somewhere.
  hand: (shape, closed) => closed || shape === "arc",
  sector: (_, closed) => closed,
  gap: (_, closed) => closed,
  // Turned as one piece, so every way round has to be the same.
  sweep: (shape) => shape === "circle",
};

export const markAllowed = (kind: MarkKind, shape: Shape, closed: boolean) =>
  NEEDS[kind]?.(shape, closed) ?? true;

/** Marks that are at a point, and so can have something drawn between them. */
const POINTS = new Set<MarkKind>(["bead", "hand", "sweep", "comet"]);

export function linkAllowed(link: Link, marks: MarkSet, dark: boolean): boolean {
  switch (link) {
    case "none":
      // Sectors that overlap have to be told apart by light, where there can be any.
      return !(dark && marks[2] === "sector");
    case "blend":
      return dark && marks.every((kind) => kind === "sector");
    case "spokes":
      return marks.every((kind) => kind === "bead" || kind === "comet");
    default:
      return marks.every((kind) => POINTS.has(kind) && kind !== "hand" && kind !== "sweep");
  }
}

export const setOf = (spec: ReadoutSpec): MarkSet => [
  spec.marks.hour.kind,
  spec.marks.minute.kind,
  spec.marks.second.kind,
];

/** How many kinds of thing are there when nothing moves. */
export const pieces = (furniture: Furniture) =>
  Number(furniture.rail !== "none") +
  Number(furniture.index.count > 0) +
  Number(furniture.start) +
  Number(furniture.plate !== "none") +
  Number(furniture.bearings);

/** The least room between two neighbouring lanes, and between a mark and the edge. */
export const CLEAR = { lanes: 3, edge: 9 };
/** The smallest a nested lane may be from its middle: inside it, a second is too short to see. */
const SMALLEST = 20;

/** Everything wrong with a spec. Nothing, for a face worth drawing. */
export function faults(spec: ReadoutSpec): string[] {
  const out: string[] = [];
  const { layout, lanes, marks, link, furniture, box } = spec;
  const rules = TABLE[layout];
  const shape = lanes.second.shape;
  const set = setOf(spec);
  const curves = {
    hour: curveOf(lanes.hour),
    minute: curveOf(lanes.minute),
    second: curveOf(lanes.second),
  };

  if (!rules.shapes.some(([s]) => s === shape)) out.push(`${layout} on a ${shape}`);
  if (!rules.marks.some(([m]) => m.join() === set.join())) out.push(`${layout} of ${set.join()}`);
  if (!rules.links.some(([l]) => l === link)) out.push(`${layout} with ${link}`);
  for (const rank of RANKS)
    if (!markAllowed(marks[rank].kind, shape, !isOpen(lanes[rank])))
      out.push(`${marks[rank].kind} on a ${shape}`);
  if (!linkAllowed(link, set, spec.palette.dark)) out.push(`${link} between ${set.join()}`);
  if (spec.paint === "gradient" && !spec.palette.dark) out.push("a gradient on a light ground");
  if (pieces(furniture) > 3) out.push("too much furniture");
  if (furniture.bearings && shape !== "circle") out.push("bearings off a circle");

  const indexed = furniture.index.count ? furniture.index.gap + 6 : 0;
  for (const rank of RANKS) {
    const { x0, y0, x1, y1 } = curves[rank].bounds();
    const about = Math.max(reach(marks[rank]), girth(marks[rank]) + indexed);
    const edge = Math.min(x0, y0, box[0] - x1, box[1] - y1) - about;
    if (edge < CLEAR.edge) out.push(`${rank} ${edge.toFixed(1)} from the edge`);
  }

  const { second } = lanes;
  // The sides of a triangle come so near its middle that a hand has no length there.
  if (second.shape === "polygon" && second.sides === 3 && set.includes("hand"))
    out.push("hands in a triangle");
  // A hand, a small bar or a wedge on its own is a stray line: it takes the shape it
  // is reading off to make a dial of it.
  const unframed = furniture.rail === "none" && furniture.plate === "none";
  if (unframed && (set.includes("hand") || (layout === "cluster" && set[2] === "sector")))
    out.push("marks with nothing round them");
  if (
    layout === "shared" &&
    RANKS.some((r) => marks[r].kind === "bead" && marks[r].shape === "bar")
  )
    out.push("bars across one path");
  if (
    layout === "cluster" &&
    RANKS.some((r) => marks[r].kind === "cells" && marks[r].cell === "dot")
  )
    out.push("dotted cells in a small dial");
  // Beads and nothing else need a path that can be seen.
  if (furniture.rail === "dashed" && set[2] === "bead") out.push("beads on a dashed path");

  if (furniture.plate === "dial") {
    const outer = [...RANKS].sort((a, b) => curves[b].length - curves[a].length)[0]!;
    const widest = Math.max(...RANKS.map((rank) => girth(marks[rank])));
    const rim = (layout === "shared" ? widest : girth(marks[outer])) + RIM;
    const { x0, y0, x1, y1 } = curveOf(inset(lanes[outer], -rim)).bounds();
    const edge = Math.min(x0, y0, box[0] - x1, box[1] - y1);
    if (edge < CLEAR.edge / 2) out.push(`the dial ${edge.toFixed(1)} from the edge`);
  }

  for (const rank of RANKS) {
    const mark = marks[rank];
    if (mark.kind !== "cells") continue;
    const pitch = curves[rank].length / mark.count;
    // Any closer and a row of cells is a grey band.
    if (pitch < (mark.cell === "dot" ? mark.width * 1.35 : 2.4))
      out.push(`${rank}'s cells run together`);
  }

  if (layout === "concentric") {
    const inward = [...RANKS].sort((a, b) => curves[b].length - curves[a].length);
    for (const [a, b] of [
      [inward[0]!, inward[1]!],
      [inward[1]!, inward[2]!],
    ] as [Rank, Rank][]) {
      const gap = inradius(lanes[a]) - inradius(lanes[b]) - girth(marks[a]) - girth(marks[b]);
      if (gap < CLEAR.lanes) out.push(`${a} and ${b} ${gap.toFixed(1)} apart`);
    }
    if (inradius(lanes[inward[2]!]) < SMALLEST) out.push("no room in the middle");
  } else if (layout !== "shared") {
    // Side by side or end to end: measured, since they may be at any angle.
    const spots = RANKS.map((rank) =>
      Array.from({ length: 60 }, (_, i) => curves[rank].at(i / 60 + 1e-6)),
    );
    for (const [a, b] of [
      [0, 1],
      [1, 2],
      [0, 2],
    ] as const) {
      let least = Infinity;
      for (const p of spots[a]!)
        for (const q of spots[b]!) least = Math.min(least, Math.hypot(p.x - q.x, p.y - q.y));
      const gap = least - girth(marks[RANKS[a]!]) - girth(marks[RANKS[b]!]);
      if (gap < CLEAR.lanes - 1) out.push(`${RANKS[a]} and ${RANKS[b]} ${gap.toFixed(1)} apart`);
    }
  }
  return out;
}
