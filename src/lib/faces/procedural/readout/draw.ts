/**
 * From a spec and a pose to a picture.
 *
 * The DOM is built once and each part hands back the function that moves it. Most
 * of them write one attribute a frame: a length of any path is a dash, because
 * `pathLength="1"` makes every path one unit long; a fading tail is a stack of
 * dashes that inherit one offset from their group; sixty cells are one dash
 * pattern. Nothing here decides anything about time. That is ./pose.ts.
 */
import type { FaceInput } from "../../kit.ts";
import { TAU, clamp, easeInOut, easeOut, lerp, scatter } from "../motion.ts";
import { el, set, stage } from "../mount.ts";
import { phases } from "../phases.ts";
import { RANKS } from "../skin.ts";
import type { Rank } from "../types.ts";
import { curveOf, inset, isOpen, type Curve, type Point } from "./path.ts";
import { lit, poseOf, type MarkPose, type Pose } from "./pose.ts";
import { RIM, girth, type Mark, type ReadoutSpec } from "./spec.ts";

const f = (value: number, places = 3) => {
  const text = value.toFixed(places);
  return Number(text) === 0 ? "0" : text;
};
const degrees = (radians: number) => (radians * 180) / Math.PI;
const NONE = { fill: "none" } as const;

interface Part {
  nodes: Element[];
  update(pose: Pose): void;
}

/** What each mark needs to know to be drawn. */
interface Ink {
  curve: Curve;
  colour: string;
  /** What the path is stroked with: the colour, or a gradient of it. */
  paint: string;
  cap: "round" | "butt";
  bg: string;
  pose(all: Pose): MarkPose;
}

const beadOf = (mark: Extract<Mark, { kind: "bead" }>, ink: Ink): SVGElement => {
  const s = mark.size;
  const fill = ink.colour;
  const block = (w: number, h: number, rx: number, more = {}) =>
    el("rect", { x: -w / 2, y: -h / 2, width: w, height: h, rx, fill, ...more });
  switch (mark.shape) {
    case "dot":
      return el("circle", { r: s / 2, fill });
    case "ring":
      return el("circle", { r: s * 0.48, fill: ink.bg, stroke: fill, "stroke-width": s * 0.24 });
    case "pill":
      return block(s * 2.2, s * 0.8, s * 0.4);
    case "bar":
      return block(s * 0.4, s * 2.1, s * 0.2);
    case "pointer":
      return el("path", {
        d: `M${f(s * 0.7)} 0L${f(-s * 0.5)} ${f(s * 0.55)}L${f(-s * 0.5)} ${f(-s * 0.55)}Z`,
        fill,
        stroke: fill,
        "stroke-width": s * 0.12,
        "stroke-linejoin": "round",
      });
    case "car":
      return el(
        "g",
        {},
        block(s * 2, s * 1.1, s * 0.32),
        el("rect", {
          x: s * 0.36,
          y: -s * 0.4,
          width: s * 0.35,
          height: s * 0.8,
          rx: s * 0.13,
          fill: ink.bg,
          opacity: 0.4,
        }),
      );
  }
};

/**
 * Some of the pieces of a path, as a dash pattern. The pattern begins at the first
 * piece shown and is slid along to it: begun at the start of the path, it would
 * have to open with a dash of no length, and a round cap draws that as a dot.
 */
export function dashes(count: number, length: number, shown: (i: number) => boolean) {
  const starts: number[] = [];
  for (let i = 0; i < count; i++) if (shown(i)) starts.push((i + 0.5) / count - length / 2);
  // None at all: the path lies in the gap.
  if (!starts.length) return { "stroke-dasharray": "0 2", "stroke-dashoffset": 0.5 };
  const gaps = starts.map((start, i) =>
    i + 1 < starts.length ? starts[i + 1]! - start - length : 2,
  );
  return {
    "stroke-dasharray": gaps.map((gap) => `${f(length, 5)} ${f(gap, 5)}`).join(" "),
    "stroke-dashoffset": f(-starts[0]!, 5),
  };
}

const CELL = { tick: 0.3, block: 0.7, dot: 0 } as const;

function markOf(mark: Mark, ink: Ink, rank: Rank, spec: ReadoutSpec): Part {
  const { curve, colour, paint, cap } = ink;
  const { centre } = curve;
  const stroke = (width: number, more = {}) =>
    el("path", {
      d: curve.d,
      ...NONE,
      stroke: paint,
      "stroke-width": width,
      "stroke-linecap": cap,
      pathLength: 1,
      ...more,
    });
  /** A stroke swells much less than a bead does: there is so much more of it. */
  const thick = (width: number, size: number) => f(width * (1 + (size - 1) * 0.3));
  const place = (node: Element, point: Point, size = 1) =>
    set(node, {
      transform: `translate(${f(point.x)} ${f(point.y)}) rotate(${f(degrees(point.angle), 2)}) scale(${f(size)})`,
    });
  const headed = (across: number) =>
    across ? [el("circle", { r: across / 2, fill: colour })] : [];

  /**
   * What a fill or a comet with nothing behind it is at the start of an open path:
   * the dot its cap makes, and its head. As the minute ends this comes up while
   * the old one goes out. A butt end with no head has nothing to show, and does not.
   */
  const successor = (across: number) => {
    if (curve.closed || rank !== "second") return null;
    const node = el("g");
    if (across) node.append(el("circle", { r: across / 2, fill: paint }));
    if ("head" in mark) node.append(...headed(mark.head));
    return {
      node,
      update: (gone: number) => {
        place(node, curve.at(0), gone);
        set(node, { visibility: gone > 0 ? "visible" : "hidden" });
      },
    };
  };

  switch (mark.kind) {
    case "bead": {
      const node = el("g", {}, beadOf(mark, ink));
      return {
        nodes: [node],
        update(all) {
          const { at, size } = ink.pose(all);
          place(node, curve.at(at), size);
        },
      };
    }

    case "fill": {
      const path = stroke(mark.width);
      const heads = headed(mark.head);
      const next = successor(cap === "round" ? mark.width : 0);
      return {
        nodes: [path, ...heads, ...(next ? [next.node] : [])],
        update(all) {
          const { at, from, size, gone } = ink.pose(all);
          const to = clamp(at);
          set(path, {
            "stroke-dasharray": `${f(Math.max(0, to - from), 5)} 3`,
            "stroke-dashoffset": f(-from, 5),
            "stroke-width": f(
              Number(mark.head ? mark.width : thick(mark.width, size)) * (1 - gone),
            ),
          });
          for (const head of heads) place(head, curve.at(to), size * (1 - gone));
          next?.update(gone);
        },
      };
    }

    case "comet": {
      // Dashes laid over each other, all ending at the head, each reaching less
      // far back: the light adds up towards it, and there is no seam between two.
      const steps = 32;
      const group = el("g");
      const rest = curve.closed ? 1 : 4;
      for (let i = 1; i <= steps; i++) {
        // i counts from the shortest, at the head, to the longest and faintest.
        const long = mark.length * (i / steps);
        const start = mark.length - long;
        group.append(
          stroke(mark.width * (1 - 0.35 * (i / steps)), {
            "stroke-linecap": "butt",
            "stroke-opacity": f(0.015 + 0.11 * (1 - i / steps)),
            "stroke-dasharray": `0 ${f(start, 5)} ${f(long, 5)} ${f(rest - mark.length, 5)}`,
          }),
        );
      }
      const heads = headed(mark.head);
      const next = successor(0);
      return {
        nodes: [group, ...heads, ...(next ? [next.node] : [])],
        update(all) {
          const { at, from, size, gone } = ink.pose(all);
          set(group, {
            "stroke-dashoffset": f(mark.length - at, 5),
            // Running off the end of an open path, it goes out and is not cut off.
            opacity: curve.closed || at <= 0 ? 1 : f(1 - from / at),
          });
          for (const head of heads) place(head, curve.at(at), size * (1 - gone));
          next?.update(gone);
        },
      };
    }

    case "sector": {
      const node = el("path", { fill: paint, "fill-opacity": mark.opacity });
      if (spec.link === "blend") node.style.mixBlendMode = "screen";
      // The leading edge, lit on the beat.
      const blade =
        rank === "second"
          ? el("path", { ...NONE, stroke: spec.palette.hour, "stroke-width": 1.6 })
          : null;
      return {
        nodes: [node, ...(blade ? [blade] : [])],
        update(all) {
          const { at, from } = ink.pose(all);
          const to = clamp(at);
          if (blade) {
            const p = curve.at(at);
            set(blade, {
              d: `M${f(centre.x)} ${f(centre.y)}L${f(p.x)} ${f(p.y)}`,
              opacity: f(0.9 * all.flash),
            });
          }
          const edge = to - from > 1e-4 ? curve.slice(from, to, true) : "";
          set(node, { d: edge ? `M${f(centre.x)} ${f(centre.y)}${edge}Z` : "M0 0" });
        },
      };
    }

    case "hand": {
      const node = el("path", { ...NONE, stroke: colour, "stroke-linecap": cap });
      const heads = headed(mark.tip);
      return {
        nodes: [node, ...heads],
        update(all) {
          const { at, size } = ink.pose(all);
          const p = curve.at(at);
          const x = lerp(centre.x, p.x, mark.inner);
          const y = lerp(centre.y, p.y, mark.inner);
          set(node, {
            d: `M${f(x)} ${f(y)}L${f(p.x)} ${f(p.y)}`,
            "stroke-width": mark.tip ? mark.width : thick(mark.width, size),
          });
          for (const head of heads) place(head, p, size);
        },
      };
    }

    case "sweep": {
      // Only ever on a circle, so the whole of it is one shape that turns.
      const wedge = el("g", { fill: colour, "fill-opacity": 0.05 });
      const steps = 12;
      for (let i = 1; i <= steps; i++) {
        const back = curve.slice(1 - mark.wake * (i / steps), 1, true);
        wedge.append(el("path", { d: `M${f(centre.x)} ${f(centre.y)}${back}Z` }));
      }
      const top = curve.at(0);
      const hand = el("path", {
        d: `M${f(centre.x)} ${f(centre.y)}L${f(top.x)} ${f(top.y)}`,
        stroke: colour,
        "stroke-width": mark.width,
        "stroke-linecap": cap,
      });
      const group = el("g", {}, wedge, hand);
      const heads = headed(mark.tip);
      return {
        nodes: [group, ...heads],
        update(all) {
          const { at, size } = ink.pose(all);
          set(group, { transform: `rotate(${f(at * 360)} ${f(centre.x)} ${f(centre.y)})` });
          for (const head of heads) place(head, curve.at(at), size);
        },
      };
    }

    case "cells": {
      const { count } = mark;
      const long = CELL[mark.cell] / count;
      const caps = { "stroke-linecap": mark.cell === "dot" ? "round" : "butt" };
      const idle = stroke(mark.idle, {
        ...caps,
        stroke: spec.palette.line,
        ...dashes(count, long, () => true),
      });
      const shown = stroke(mark.width, caps);
      // The one being filled comes up as it fills. Between two of them that is
      // the only thing that says the hour or the minute is under way at all.
      const next = stroke(mark.width, caps);
      const latest = rank === "second" ? stroke(mark.width, { ...caps, stroke: colour }) : null;
      return {
        nodes: [idle, shown, next, ...(latest ? [latest] : [])],
        update(all) {
          const { at, from } = ink.pose(all);
          const reached = clamp(at) * count + 1e-4;
          const whole = Math.floor(reached);
          const first = from * count;
          const cleared = rank === "second" ? all.scatter : 0;
          const gone = (i: number) => cleared > 0 && 0.05 + 0.9 * scatter(i, 3) < cleared;
          set(shown, {
            ...dashes(count, long, (i) => i < whole && i >= first && !gone(i)),
          });
          const part = reached - whole;
          const upcoming = whole < count && !gone(whole) && whole >= first;
          set(next, {
            ...dashes(count, long, (i) => upcoming && i === whole),
            "stroke-opacity": f(part < 0.001 ? 0 : part),
          });
          if (latest) {
            const on = all.flash > 0.004 && whole > 0 && !cleared;
            set(latest, {
              ...dashes(count, long, (i) => on && i === whole - 1),
              "stroke-width": f(mark.width * (1 + 0.3 * all.flash)),
            });
          }
        },
      };
    }

    case "gap": {
      const path = stroke(mark.width, { "stroke-linecap": "butt" });
      return {
        nodes: [path],
        update(all) {
          const { at, size } = ink.pose(all);
          const notch = mark.notch * (1 + (size - 1) * 0.8);
          if (curve.closed) {
            set(path, {
              "stroke-dasharray": `${f(1 - notch, 5)} ${f(notch, 5)}`,
              "stroke-dashoffset": f(-(at + notch / 2), 5),
            });
          } else {
            const [a, b] = [clamp(at - notch / 2), clamp(at + notch / 2)];
            set(path, { "stroke-dasharray": `${f(a, 5)} ${f(b - a, 5)} ${f(1 - b, 5)} 3` });
          }
        },
      };
    }
  }
}

/** Everything a face draws, in order, into a box of its own. */
export function mountReadout(spec: ReadoutSpec, host: HTMLElement, initial: FaceInput) {
  const { palette, furniture, marks } = spec;
  const [width, height] = spec.box;
  const { root, svg, id, remove } = stage(host, {
    viewBox: [0, 0, width, height],
    background: palette.bg,
  });
  const on = lit(spec, spec.juice);
  const defs = el("defs");
  svg.append(defs);

  const curves = {
    hour: curveOf(spec.lanes.hour),
    minute: curveOf(spec.lanes.minute),
    second: curveOf(spec.lanes.second),
  };
  const one = spec.layout === "shared";
  const nested = one || spec.layout === "concentric";
  /** The lanes from the outermost in, by how long they are. */
  const inward = [...RANKS].sort((a, b) => curves[b].length - curves[a].length);
  const outer = inward[0]!;
  const inner = inward[2]!;
  const widest = Math.max(...RANKS.map((rank) => girth(marks[rank])));
  const parts: Part[] = [];

  // ── What is there when nothing moves ──

  const outline = (rank: Rank, by: number) => curveOf(inset(spec.lanes[rank], by)).d;
  if (furniture.plate === "dial") {
    for (const rank of nested ? [outer] : spec.layout === "cluster" ? RANKS : []) {
      const rim = (one ? widest : girth(marks[rank])) + RIM;
      svg.append(
        el("path", {
          d: outline(rank, -rim),
          fill: palette.surface,
          stroke: palette.line,
          "stroke-width": 1.2,
        }),
      );
    }
  } else if (furniture.plate === "moon") {
    svg.append(
      el("path", {
        d: outline(inner, girth(marks[inner]) + 9),
        fill: palette.surface,
        stroke: palette.line,
        "stroke-width": 1.2,
      }),
    );
  }

  const spoke = (at: Point, from: { x: number; y: number }) =>
    `M${f(from.x)} ${f(from.y)}L${f(at.x)} ${f(at.y)}`;
  if (furniture.bearings) {
    const rim = curves[outer];
    svg.append(
      el("path", {
        d: Array.from({ length: 12 }, (_, i) => spoke(rim.at(i / 12), rim.centre)).join(""),
        ...NONE,
        stroke: palette.line,
        "stroke-width": 0.7,
        opacity: 0.7,
      }),
    );
  }

  /** Everything that is one lane's, to be moved as one where a face does that. */
  const groupOf = (rank: Rank): Element => {
    if (!on.has("nod")) return svg;
    const group = el("g");
    const { x, y } = curves[rank].centre;
    parts.push({
      nodes: [],
      update(pose) {
        // On one path the three go as one, or the marks would come off it.
        const k = 1 - 0.035 * pose.nod[one ? "second" : rank];
        set(group, {
          transform: `translate(${f(x * (1 - k))} ${f(y * (1 - k))}) scale(${f(k, 5)})`,
        });
      },
    });
    svg.append(group);
    return group;
  };

  if (furniture.rail !== "none") {
    for (const rank of one ? (["second"] as const) : RANKS) {
      const mark = marks[rank];
      if (mark.kind === "cells" || mark.kind === "gap") continue;
      const band = furniture.rail === "band";
      const across = one
        ? widest * 2
        : mark.kind === "fill" || mark.kind === "comet"
          ? mark.width
          : girth(mark) * 2 + 3;
      const rail = el("path", {
        d: curves[rank].d,
        ...NONE,
        stroke: palette.line,
        "stroke-width": band ? f(across) : 1.4,
        "stroke-linecap": spec.cap,
        "stroke-opacity": band ? 0.5 : 0.95,
      });
      if (furniture.rail === "dashed") {
        // As many as fit, so the pattern closes on itself.
        const count = Math.round(curves[rank].length / 6);
        set(rail, { pathLength: count, "stroke-dasharray": "0.4 0.6", "stroke-linecap": "butt" });
      }
      groupOf(rank).append(rail);
    }
  }

  /** The index is round the outermost lane, or round each where they are apart. */
  const { index } = furniture;
  const indexed: Rank[] = index.count ? (nested ? [outer] : [...RANKS]) : [];
  const ticks = (rank: Rank, i: number, long: number) => {
    const curve = curves[rank];
    const p = curve.at(i / index.count);
    const off = (one ? widest : girth(marks[rank])) + index.gap;
    const [nx, ny] = [Math.sin(p.angle), -Math.cos(p.angle)];
    const x = p.x + nx * off;
    const y = p.y + ny * off;
    return index.as === "dot"
      ? `M${f(x)} ${f(y)}h0.01`
      : `M${f(x)} ${f(y)}L${f(x + nx * long)} ${f(y + ny * long)}`;
  };
  const tickStyle = (heavy: boolean) => ({
    ...NONE,
    "stroke-linecap": index.as === "dot" ? "round" : "butt",
    "stroke-width": (index.as === "dot" ? 2.6 : 1.4) * (heavy ? 1 : 0.6),
  });
  for (const rank of indexed) {
    const ends = curves[rank].closed ? 0 : 1;
    const all = Array.from({ length: index.count + ends }, (_, i) => i);
    const major = (i: number) => index.count !== 60 || i % 5 === 0;
    const draw = (which: number[], heavy: boolean) =>
      el("path", {
        d: which.map((i) => ticks(rank, i, heavy ? 5 : 3)).join(""),
        ...tickStyle(heavy),
        stroke: heavy ? palette.minute : palette.line,
        opacity: heavy ? 0.6 : 1,
      });
    svg.append(draw(all.filter(major), true));
    if (index.count === 60)
      svg.append(
        draw(
          all.filter((i) => !major(i)),
          false,
        ),
      );
  }
  if (on.has("flash") && indexed.length) {
    const rank = nested ? outer : "second";
    const light = el("path", { ...tickStyle(true), stroke: palette.second });
    svg.append(light);
    parts.push({
      nodes: [],
      update(pose) {
        const at = pose.second.at * index.count;
        const nearest = Math.round(at);
        const close = clamp(1 - Math.abs(at - nearest) / Math.max(0.5, index.count / 60));
        set(light, {
          d: ticks(rank, nearest, 6),
          opacity: f(pose.flash * close),
        });
      },
    });
  }

  if (furniture.start) {
    const mark = (rank: Rank, by: number) => {
      const p = curves[rank].at(0);
      return { x: p.x + Math.sin(p.angle) * by, y: p.y - Math.cos(p.angle) * by, angle: 0 };
    };
    const over = (rank: Rank) => (one ? widest : girth(marks[rank])) + 3;
    const lines = nested
      ? [spoke(mark(outer, over(outer)), mark(inner, -over(inner)))]
      : RANKS.map((rank) => spoke(mark(rank, over(rank)), mark(rank, -over(rank))));
    svg.append(
      el("path", { d: lines.join(""), stroke: palette.minute, "stroke-width": 1.4, opacity: 0.75 }),
    );
  }

  // ── Between the three ──

  const points = (pose: Pose) => RANKS.map((rank) => curves[rank].at(pose[rank].at));
  if (spec.link === "hull" || spec.link === "chords" || spec.link === "spokes") {
    const shape = el("path", {
      fill: spec.link === "hull" ? palette.second : "none",
      "fill-opacity": 0.08,
      stroke: palette.minute,
      "stroke-width": 1.1,
      "stroke-linejoin": "round",
      "stroke-opacity": 0.85,
    });
    svg.append(shape);
    parts.push({
      nodes: [],
      update(pose) {
        const [h, m, s] = points(pose) as [Point, Point, Point];
        const { centre } = curves[outer];
        if (spec.link === "spokes") {
          set(shape, { d: [h, m, s].map((p) => spoke(p, centre)).join("") });
          return;
        }
        // Each side is a curve whose handle is on the side itself until the beat
        // pushes it out from the middle.
        const side = (a: Point, b: Point) => {
          const x = (a.x + b.x) / 2;
          const y = (a.y + b.y) / 2;
          const bow = 1 + 0.14 * pose.flex;
          return `Q${f(lerp(centre.x, x, bow))} ${f(lerp(centre.y, y, bow))} ${f(b.x)} ${f(b.y)}`;
        };
        const start = `M${f(h.x)} ${f(h.y)}`;
        set(shape, {
          d: start + side(h, m) + side(m, s) + (spec.link === "hull" ? `${side(s, h)}Z` : ""),
        });
      },
    });
  }

  // ── The marks ──

  if (spec.paint === "gradient") {
    for (const [i, rank] of RANKS.entries()) {
      const curve = curves[rank];
      const next = RANKS[(i + 1) % 3]!;
      const box = curve.bounds();
      const ends = curve.closed
        ? { x1: box.x1, y1: box.y0, x2: box.x0, y2: box.y1 }
        : { x1: curve.at(0).x, y1: curve.at(0).y, x2: curve.at(1).x, y2: curve.at(1).y };
      defs.append(
        el(
          "linearGradient",
          { id: id(rank), gradientUnits: "userSpaceOnUse", ...ends },
          el("stop", { offset: 0, "stop-color": palette[rank] }),
          el("stop", { offset: 1, "stop-color": palette[next] }),
        ),
      );
    }
  }
  const layer = el("g");
  layer.style.isolation = "isolate";
  // Sectors lie on top of one another, largest first. Otherwise heaviest first,
  // so that where two meet the lighter one is seen.
  const order = marks.second.kind === "sector" ? inward : RANKS;
  for (const rank of order) {
    const ink: Ink = {
      curve: curves[rank],
      colour: palette[rank],
      paint: spec.paint === "gradient" ? `url(#${id(rank)})` : palette[rank],
      cap: spec.cap,
      bg: palette.bg,
      pose: (all) => all[rank],
    };
    const part = markOf(marks[rank], ink, rank, spec);
    parts.push(part);
    const nodes = [...(rank === "second" ? extras() : []), ...part.nodes];
    if (on.has("nod")) {
      const group = groupOf(rank);
      group.append(...nodes);
      layer.append(group);
    } else layer.append(...nodes);
  }
  svg.append(layer);

  if (furniture.pin) {
    const { x, y } = curves[outer].centre;
    svg.append(el("circle", { cx: x, cy: y, r: 3.4, fill: palette.hour }));
  }

  // ── The second's answers, under its mark ──

  function extras(): Element[] {
    const curve = curves.second;
    const mark = marks.second;
    const colour = palette.second;
    const nodes: Element[] = [];
    /** How big the thing at the head is, to size what comes off it by. */
    const body = Math.max(2.5, mark.kind === "sector" ? 3 : girth(mark));
    /** How far something may go from here before it meets the edge of the box. */
    const room = (p: { x: number; y: number }) =>
      Math.max(0, Math.min(p.x, p.y, width - p.x, height - p.y) - 1.5);

    if (on.has("cascade")) {
      for (const rank of one ? (["second"] as const) : RANKS) {
        const lane = el("path", {
          d: curves[rank].d,
          ...NONE,
          stroke: palette[rank],
          "stroke-width": f(Math.max(1.2, (one ? 1 : girth(marks[rank])) * 0.5)),
        });
        nodes.push(lane);
        parts.push({
          nodes: [],
          update: (pose) => set(lane, { "stroke-opacity": f(0.32 * pose.cascade[rank]) }),
        });
      }
    }

    if (on.has("glow")) {
      const shade = id("glow");
      defs.append(
        el(
          "radialGradient",
          { id: shade },
          el("stop", { offset: 0.15, "stop-color": colour, "stop-opacity": 0.9 }),
          el("stop", { offset: 0.5, "stop-color": colour, "stop-opacity": 0.25 }),
          el("stop", { offset: 1, "stop-color": colour, "stop-opacity": 0 }),
        ),
      );
      const halo = el("circle", { fill: `url(#${shade})` });
      nodes.push(halo);
      parts.push({
        nodes: [],
        update(pose) {
          const p = curve.at(pose.second.at);
          set(halo, {
            cx: f(p.x),
            cy: f(p.y),
            r: f(Math.min(room(p), 9 + body * 2.4)),
            opacity: f(pose.glow),
          });
        },
      });
    }

    if (on.has("wake")) {
      // Two dashes, a long faint one and a short one: a streak, not a shadow.
      const longest = Math.min(0.09, 34 / curve.length);
      const streaks = [1, 0.5].map((share) => ({
        share,
        node: el("path", {
          d: curve.d,
          ...NONE,
          stroke: colour,
          "stroke-width": f(Math.min(body * 1.1, 7)),
          "stroke-opacity": 0.32,
          "stroke-linecap": spec.cap,
          pathLength: 1,
        }),
      }));
      nodes.push(...streaks.map(({ node }) => node));
      parts.push({
        nodes: [],
        update(pose) {
          const at = curve.closed ? pose.second.at : clamp(pose.second.at);
          for (const { share, node } of streaks) {
            const back = longest * share * pose.wake;
            const long = curve.closed ? back : Math.min(back, at);
            set(node, {
              visibility: long > 0.0005 ? "visible" : "hidden",
              "stroke-dasharray": `${f(long, 5)} ${f((curve.closed ? 1 : 4) - long, 5)}`,
              "stroke-dashoffset": f(long - at, 5),
            });
          }
        },
      });
    }

    if (on.has("ripple")) {
      const wave = el("circle", { ...NONE, stroke: colour });
      nodes.push(wave);
      const far = 9 + body * 1.8;
      parts.push({
        nodes: [],
        update(pose) {
          const p = curve.at(pose.second.at);
          const u = pose.ripple;
          set(wave, {
            cx: f(p.x),
            cy: f(p.y),
            r: f(Math.min(room(p), lerp(body * 0.8, body + far, easeOut(u)))),
            "stroke-width": f(1.8 * (1 - u) + 0.3),
            opacity: f(u > 0 ? 0.7 * (1 - u) * clamp(u * 12) : 0),
          });
        },
      });
    }

    if (on.has("collapse") && !isOpen(spec.lanes.second)) {
      // The lane itself, let go of, falling in to the middle.
      const { x, y } = curve.centre;
      const lane = el("path", { d: curve.d, ...NONE, stroke: colour, "stroke-width": 1.6 });
      nodes.push(lane);
      parts.push({
        nodes: [],
        update(pose) {
          const u = pose.collapse;
          const k = 1 - 0.92 * easeOut(u);
          set(lane, {
            transform: `translate(${f(x * (1 - k))} ${f(y * (1 - k))}) scale(${f(k)})`,
            opacity: f(u > 0 ? 0.75 * (1 - u) * clamp(u * 14) : 0),
          });
        },
      });
    }

    if (on.has("lap")) {
      for (const rank of one ? (["second"] as const) : RANKS) {
        const long = 0.1;
        const light = el("path", {
          d: curves[rank].d,
          ...NONE,
          stroke: colour,
          "stroke-width": f(Math.max(1.4, (one ? 3 : girth(marks[rank])) * 0.7)),
          "stroke-linecap": spec.cap,
          "stroke-dasharray": `${long} 3`,
          pathLength: 1,
        });
        nodes.push(light);
        parts.push({
          nodes: [],
          update({ lap: u }) {
            set(light, {
              "stroke-dashoffset": f(-easeInOut(u) * (1 - long), 5),
              opacity: f(0.9 * Math.sin(Math.PI * u)),
            });
          },
        });
      }
    }

    if (on.has("burst")) {
      const sparks = Array.from({ length: 11 }, (_, i) => ({
        angle: (i + 0.7 * scatter(i, 1)) * (TAU / 11),
        far: 14 + 26 * scatter(i, 2),
        r: 0.9 + 1.5 * scatter(i, 3),
        node: el("circle", { fill: i % 3 ? colour : palette.hour }),
      }));
      nodes.push(...sparks.map(({ node }) => node));
      const home = curve.at(0);
      parts.push({
        nodes: [],
        update({ burst: u }) {
          for (const { angle, far, r, node } of sparks) {
            const out = far * easeOut(u);
            set(node, {
              cx: f(clamp(home.x + Math.cos(angle) * out, 4, width - 4)),
              cy: f(clamp(home.y + Math.sin(angle) * out, 4, height - 4)),
              r: f(r * (1 - u * 0.6)),
              opacity: f(u > 0 ? (1 - u) * clamp(u * 16) : 0),
            });
          }
        },
      });
    }

    if (on.has("visitor")) {
      const streak = el("path", {
        ...NONE,
        stroke: palette.hour,
        "stroke-width": 1.3,
        "stroke-linecap": "round",
      });
      nodes.push(streak);
      parts.push({
        nodes: [],
        update({ visitor: { nth, at: u } }) {
          // Side to side, on a slant of its own each time, and always inside.
          const [y0, y1] = [scatter(nth, 5), scatter(nth, 6)].map(
            (v) => height * (0.12 + 0.76 * v),
          );
          const flip = scatter(nth, 7) < 0.5;
          const spot = (v: number) => {
            const across = lerp(0.06, 0.94, clamp(v));
            const x = width * (flip ? 1 - across : across);
            return `${f(x)} ${f(lerp(y0!, y1!, clamp(v)))}`;
          };
          set(streak, {
            d: `M${spot(u - 0.13)}L${spot(u)}`,
            opacity: f(0.8 * Math.sin(Math.PI * u) ** 2),
          });
        },
      });
    }
    return nodes;
  }

  const update = (input: FaceInput) => {
    const pose = poseOf(spec, phases(input));
    for (const part of parts) part.update(pose);
  };
  update(initial);
  return { root, update, destroy: remove };
}
