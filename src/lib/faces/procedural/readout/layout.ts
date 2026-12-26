/**
 * Where the three lanes go.
 *
 * Each layout is a way of getting from three marks, whose widths are already
 * known, to three paths that leave room for them. After this nobody needs to know
 * which layout it was: what comes out is coordinates.
 */
import type { Rng } from "../seed.ts";
import { RANKS } from "../skin.ts";
import type { Rank } from "../types.ts";
import { fitted, inradius, inset, type Path, type Shape } from "./path.ts";
import { BEAD, MOST, RIM, girth, reach, type Furniture, type Layout, type Mark } from "./spec.ts";
import { CLEAR } from "./table.ts";

export interface Placed {
  box: [number, number];
  lanes: Record<Rank, Path>;
  /** What the layout is called, once it is known which way it came out. */
  arrangement: string;
}

/** A shape at no particular size, to be fitted to a box. */
function shapeFrom(own: Rng, shape: Shape, layout: Layout): Path {
  const at = { x: 100, y: 100, r: 80 };
  switch (shape) {
    case "polygon": {
      const sides = own.weighted<number>(
        layout === "split"
          ? [
              [3, 5],
              [4, 3],
              [6, 3],
            ]
          : [
              [3, layout === "shared" ? 3 : 1],
              [4, 3],
              [5, 2],
              [6, 3],
              [8, 2],
            ],
      );
      // Cut in three, it has to be cut at its corners.
      const flat = layout !== "split" && sides % 2 === 0 && own.chance(0.6);
      const apothem = 80 * Math.cos(Math.PI / sides);
      const corner = apothem * (layout === "split" ? 0 : own.pick([0.12, 0.25, 0.4]));
      return { shape, ...at, sides, corner, flat };
    }
    case "squircle":
      return { shape, ...at, n: own.pick([3, 4, 5]) };
    case "stadium": {
      const h = 100;
      const w = h * own.pick([1.5, 1.7, 1.9]);
      return { shape, x: 100, y: 100, w, h, corner: (h / 2) * own.pick([0.5, 0.75, 1]) };
    }
    case "arc":
      return { shape, ...at, sweep: own.pick([180, 220, 240, 270, 300]) };
    default:
      return { shape: "circle", ...at };
  }
}

const boxFor = (path: Path): [number, number] =>
  path.shape === "stadium" || (path.shape === "arc" && path.sweep <= 180) ? [300, 200] : [200, 200];

export function place(
  own: Rng,
  sizes: Rng,
  layout: Layout,
  shape: Shape,
  marks: Record<Rank, Mark>,
  furniture: Furniture,
): Placed | null {
  const extra = furniture.index.count
    ? furniture.index.gap + 6
    : furniture.plate === "dial"
      ? // A plate grows faster at its corners than at its sides, a triangle's most.
        (RIM - CLEAR.edge / 2) * (shape === "polygon" ? 1.8 : 1)
      : 0;
  const about = (rank: Rank) => Math.max(reach(marks[rank]), girth(marks[rank]) + extra);
  const edge = CLEAR.edge + sizes.range(1, 5);
  const most = Math.max(...RANKS.map(about));

  switch (layout) {
    case "concentric": {
      // Of sectors the largest has to be the faintest, and that is the second.
      const secondOut = marks.second.kind === "sector" || own.chance(0.55);
      const order: Rank[] = secondOut ? ["second", "minute", "hour"] : ["hour", "minute", "second"];
      const start = shapeFrom(own, shape, layout);
      const box = boxFor(start);
      const outer = fitted(start, ...box, edge + about(order[0]!));
      const sector = marks.second.kind === "sector";
      // Either as close as eclipse's or spread over the whole dial, as the radar's.
      const room = inradius(outer);
      const spread = sector || ["bead", "sweep"].includes(marks.second.kind) || own.chance(0.35);
      const gap = sizes.range(5, 9);
      const lanes = {} as Record<Rank, Path>;
      let by = 0;
      for (const [i, rank] of order.entries()) {
        if (i > 0) {
          const touching = girth(marks[order[i - 1]!]) + girth(marks[rank]);
          by += Math.max(touching + gap, spread ? room * sizes.range(0.23, 0.3) : 0);
        }
        if (by >= room) return null;
        lanes[rank] = inset(outer, by);
      }
      return {
        box,
        lanes,
        arrangement: secondOut ? "concentric, second out" : "concentric, hour out",
      };
    }

    case "shared": {
      const start = shapeFrom(own, shape, layout);
      const box = boxFor(start);
      const path = fitted(start, ...box, edge + most);
      return { box, lanes: { hour: path, minute: path, second: path }, arrangement: "shared" };
    }

    case "split": {
      const start = shapeFrom(own, shape, layout);
      const box = boxFor(start);
      const path = fitted(start, ...box, edge + most);
      const length = 2 * Math.PI * inradius(path) * (path.shape === "arc" ? path.sweep / 360 : 1);
      const gap = (2 * most + 5) / length;
      // A square has a side to spare, and the second gets it.
      const big =
        path.shape === "polygon" && path.sides === 4
          ? 2
          : path.shape === "polygon"
            ? 1
            : own.pick([1, 2]);
      const cut = shares(big, path.shape === "arc" ? gap * 0.8 : gap, path.shape !== "arc");
      const reverse = path.shape === "polygon" && path.sides === 3 && own.chance(0.4);
      return {
        box,
        lanes: ranks(cut.map((span) => ({ ...path, ...(reverse ? { reverse } : {}), span }))),
        arrangement: "split",
      };
    }

    case "stack": {
      const way = own.weighted<"rows" | "columns" | "star">([
        ["rows", 5],
        ["columns", 3],
        ["star", 2],
      ]);
      const box: [number, number] = way === "rows" && own.chance(0.5) ? [300, 200] : [200, 200];
      const pitch = sizes.range(44, 56);
      const long = edge + 4 + Math.max(...RANKS.map((rank) => overhang(marks[rank])));
      if (way === "star") {
        // Three spokes from a gap in the middle, the hour's straight up. The other
        // two reach half as far down as it does up, so the middle is below centre.
        // A short fill with a head on it is a light bulb.
        if (
          RANKS.some(
            (rank) =>
              marks[rank].kind === "fill" &&
              girth(marks[rank]) * 2 > (marks[rank] as { width: number }).width,
          )
        )
          return null;
        const from = 6 + most;
        const room = box[1] - 2 * (edge + most);
        const to = Math.min(room / 1.5, room / Math.sqrt(3));
        const y = 100 + to / 4;
        const lanes = [0, 1, 2].map((i) => {
          const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          return {
            shape: "segment" as const,
            x1: 100 + c * from,
            y1: y + s * from,
            x2: 100 + c * to,
            y2: y + s * to,
          };
        });
        return { box, lanes: ranks(lanes), arrangement: "star" };
      }
      const stair = own.chance(0.35) ? sizes.range(0.12, 0.2) : 0;
      const lanes = [-1, 0, 1].map((i) => {
        const full = (way === "rows" ? box[0] : box[1]) - 2 * long;
        const length = full * (1 - stair * (1 - i));
        const across = (way === "rows" ? box[1] : box[0]) / 2 + i * pitch;
        return way === "rows"
          ? { shape: "segment" as const, x1: long, y1: across, x2: long + length, y2: across }
          : // Up from the bottom, as a level rises.
            {
              shape: "segment" as const,
              x1: across,
              y1: box[1] - long,
              x2: across,
              y2: box[1] - long - length,
            };
      });
      return { box, lanes: ranks(lanes), arrangement: way };
    }

    case "cluster": {
      const row = own.chance(0.35);
      const box: [number, number] = row ? [400, 200] : [200, 200];
      const start = shapeFrom(own, shape, layout);
      const ratio = sizes.range(1.12, 1.4);
      const secondBig = own.chance(0.6);
      const r = secondBig ? [1, ratio, ratio * ratio * 1.05] : [ratio * ratio, ratio, 1.05];
      const turn = sizes.range(-0.45, 0.45) + (secondBig ? 0 : Math.PI);
      const dials = packed(r as Three, row, turn, 2 * most + 4, box, edge + most);
      const lanes = dials.map(({ x, y, r: size }) => {
        const one = fitted(start, 2 * size, 2 * size, 0) as Extract<Path, { x: number }>;
        return { ...one, x: one.x - size + x, y: one.y - size + y };
      });
      return { box, lanes: ranks(lanes), arrangement: row ? "row of dials" : "cluster" };
    }
  }
}

type Three = [number, number, number];

/**
 * Three dials of given proportions, in a row or each touching the other two but
 * for a gap, as large as the box lets them be. The gap is in the box's units and
 * the proportions are not, so how big they come out depends on how big they come
 * out: from a guess, it settles in a few rounds.
 */
function packed(
  r: Three,
  row: boolean,
  turn: number,
  apart: number,
  box: [number, number],
  clearance: number,
): { x: number; y: number; r: number }[] {
  let k = 40;
  let out: { x: number; y: number; r: number }[] = [];
  for (let round = 0; round < 12; round++) {
    const gap = apart / k;
    const ab = r[0] + r[1] + gap;
    const bc = r[1] + r[2] + gap;
    const ac = r[0] + r[2] + gap;
    // The third corner of a triangle, from its three sides.
    const x = (ab * ab + ac * ac - bc * bc) / (2 * ab);
    const y = Math.sqrt(ac * ac - x * x);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const spots: [number, number][] = row
      ? [
          [0, 0],
          [ab, 0],
          [ab + bc, 0],
        ]
      : [
          [0, 0],
          [ab * c, ab * s],
          [x * c - y * s, x * s + y * c],
        ];
    const x0 = Math.min(...spots.map(([at], i) => at - r[i]!));
    const x1 = Math.max(...spots.map(([at], i) => at + r[i]!));
    const y0 = Math.min(...spots.map(([, at], i) => at - r[i]!));
    const y1 = Math.max(...spots.map(([, at], i) => at + r[i]!));
    k = Math.min((box[0] - 2 * clearance) / (x1 - x0), (box[1] - 2 * clearance) / (y1 - y0));
    out = spots.map(([px, py], i) => ({
      x: box[0] / 2 + (px - (x0 + x1) / 2) * k,
      y: box[1] / 2 + (py - (y0 + y1) / 2) * k,
      r: r[i]! * k,
    }));
  }
  return out;
}

/** How far past the end of an open path a mark goes, when it is at the end. */
const overhang = (mark: Mark) =>
  mark.kind === "bead"
    ? BEAD[mark.shape].along * mark.size * MOST
    : mark.kind === "cells"
      ? 0
      : reach(mark);

const ranks = (lanes: Path[]): Record<Rank, Path> => ({
  hour: lanes[0]!,
  minute: lanes[1]!,
  second: lanes[2]!,
});

/** One path cut in three, with a gap between each two: `big` is how many times
 *  the other ranks' share the second gets. */
function shares(big: number, gap: number, closed = false): [number, number][] {
  const unit = 1 / (2 + big);
  const cuts = [0, unit, 2 * unit, 1];
  return [0, 1, 2].map((i) => {
    const first = !closed && i === 0;
    const last = !closed && i === 2;
    return [cuts[i]! + (first ? 0 : gap / 2), cuts[i + 1]! - (last ? 0 : gap / 2)];
  });
}
