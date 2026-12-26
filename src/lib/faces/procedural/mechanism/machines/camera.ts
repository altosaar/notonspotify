/**
 * One plain dial, and how it is looked at: hand-tips-zoom. A camera follows the
 * tip of a hand, so the hand holds still in its window and the dial goes by. A
 * tape is the same thing unrolled: the scale moves, the pointer stays.
 */
import { TAU, bump, ring } from "../../motion.ts";
import { el, set } from "../../mount.ts";
import { round } from "../../seed.ts";
import { RANKS } from "../../skin.ts";
import type { Rank } from "../../types.ts";
import { f, polar, type Point } from "../drivers.ts";
import type { Now } from "../now.ts";
import type { Camera } from "../spec.ts";
import { TURNING, group, turningSpan, type Template } from "../template.ts";

/** The dial, in its own units, and how far each hand reaches on it. */
const DIAL = 60;
const HANDS: Record<Rank, number> = { hour: 31, minute: 45, second: 50 };
/** In a window of its own a hand reaches the ticks: there is nothing else to see. */
const OWN = 47;

/** The three windows: where each is, and half its size. */
export const windowsOf = (machine: Camera): Record<Rank, { at: Point; r: number }> => {
  const [fx, fy] = [machine.across ? -1 : 1, machine.down ? -1 : 1];
  const square = machine.frame === "square";
  const put = (x: number, y: number, r: number) => ({ at: [x * fx, y * fy] as Point, r });
  return square
    ? { second: put(-30, 0, 54), minute: put(57, 27, 27), hour: put(57, -30, 24) }
    : { second: put(-30, 26, 54), minute: put(54, -14, 30), hour: put(-8, -60, 24) };
};

const clockwise = (now: Now): Record<Rank, number> => ({
  hour: now.h,
  minute: now.m,
  second: now.s,
});

export const camera: Template<Camera> = {
  deal(rng) {
    const view = rng.weighted([
      ["overlay", 1.5],
      ["windows", 3],
      ["loupe", 3],
      ["tape", 3.5],
    ] as const);
    const frame = view === "loupe" ? "round" : rng.pick(["round", "square"] as const);
    const zoom =
      view === "overlay"
        ? rng.range(3.2, 3.8)
        : view === "windows"
          ? rng.range(1.7, 2.5)
          : view === "loupe"
            ? rng.range(1.9, 2.6)
            : rng.range(0.9, 1.35);
    return {
      machine: {
        kind: "camera",
        view,
        frame,
        zoom: round(zoom, 2),
        across: rng.chance(0.5),
        down: rng.chance(0.5),
        drum: view === "tape" && rng.chance(0.5),
      },
      box: [200, 200],
    };
  },

  traits: (machine) => ({
    machine: "camera",
    view: machine.view === "tape" && machine.drum ? "drum" : machine.view,
    frame: machine.view === "tape" ? (machine.across ? "on end" : "level") : machine.frame,
    zoom: `${machine.zoom}×`,
  }),

  gaits: TURNING,
  menu: {
    2: ["settle", "pulse"],
    3: ["give", "ripple", "glow", "recoil"],
    4: ["tension", "flourish", "burst", "stumble"],
  },
  span: (_, spec) => turningSpan(spec),

  draw(machine, bench) {
    return machine.view === "tape" ? tape(machine, bench) : dials(machine, bench);
  },
};

function dials(
  machine: Camera,
  { spec, palette, stroke, on, id, back, front }: Parameters<Template<Camera>["draw"]>[1],
): ReturnType<Template<Camera>["draw"]> {
  const { view, zoom } = machine;
  const give = on("give");
  const loupe = view === "loupe";
  const defs = el("defs");
  back.append(defs);

  /** A dial and the hands asked for, with widths that come out right at `scale`. */
  const dial = (
    scale: number,
    hands: readonly Rank[],
    ink: (rank: Rank) => string,
    tick: string,
  ) => {
    const marks = (each: (i: number) => boolean, long: number, width: number, opacity = 1) => {
      let d = "";
      for (let i = 0; i < 60; i++) {
        if (!each(i)) continue;
        const [a, b] = [polar((i / 60) * TAU, DIAL), polar((i / 60) * TAU, DIAL - long)];
        d += `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`;
      }
      return el("path", {
        d,
        fill: "none",
        stroke: tick,
        "stroke-width": f(width / scale),
        "stroke-linecap": "round",
        opacity,
      });
    };
    const turning = hands.map((rank) => ({
      rank,
      line: el("line", {
        stroke: ink(rank),
        "stroke-width": f((stroke[rank] * (loupe && scale > 1 ? 1.5 : 1)) / scale),
        "stroke-linecap": spec.stroke.cap,
      }),
    }));
    const g = group(
      marks((i) => i % 5 !== 0, 3.2, 0.8, 0.6),
      marks((i) => i % 5 === 0 && i % 15 !== 0, 6.5, 1.2),
      marks((i) => i % 15 === 0, 9.5, 2),
      ...turning.map((t) => t.line),
    );
    return {
      g,
      pose(now: Now, reach: (rank: Rank) => number) {
        const turn = clockwise(now);
        for (const { rank, line } of turning) {
          const [a, b] = [
            polar(turn[rank] * TAU + Math.PI, rank === "second" ? 9 : 0),
            polar(turn[rank] * TAU, reach(rank)),
          ];
          set(line, { x1: f(a[0]), y1: f(a[1]), x2: f(b[0]), y2: f(b[1]) });
        }
      },
    };
  };

  const frameOf = (
    at: Point,
    r: number,
    square: boolean,
    attributes: Record<string, string | number>,
  ) =>
    square
      ? el("rect", {
          x: f(at[0] - r),
          y: f(at[1] - r),
          width: f(2 * r),
          height: f(2 * r),
          rx: 5,
          ...attributes,
        })
      : el("circle", { cx: f(at[0]), cy: f(at[1]), r: f(r), ...attributes });

  const hub = (parent: Element) => {
    const dot = el("circle", { fill: palette.second });
    parent.append(dot);
    return dot;
  };
  /** The camera leans in on the beat, and out again. */
  const lean = (now: Now) => zoom * (1 + 0.035 * give * now.boost * ring(now.sf, 1.5, 0.6));
  const look = (g: Element, at: Point, tip: Point, scale: number) =>
    set(g, {
      transform: `translate(${f(at[0] - tip[0] * scale)} ${f(at[1] - tip[1] * scale)}) scale(${f(scale)})`,
    });

  if (loupe) {
    const plain = (rank: Rank) => palette[rank];
    const small = dial(1, RANKS, plain, palette.line);
    const big = dial(zoom, RANKS, plain, palette.minute);
    const r = 25;
    const mask = el("circle", { r });
    defs.append(el("clipPath", { id: id("lens") }, mask));
    const glass = el("circle", { r, fill: palette.surface });
    const rim = el("circle", { r, fill: "none", stroke: palette.second, "stroke-width": 1.6 });
    back.append(small.g, el("circle", { cx: 0, cy: 0, r: 2.6, fill: palette.hour }));
    front.append(glass, el("g", { "clip-path": `url(#${id("lens")})` }, big.g), rim);
    const dot = hub(front);
    const reach = (rank: Rank) => HANDS[rank];
    const tip = (now: Now) => polar(now.s * TAU, HANDS.second);
    return {
      paint(now) {
        small.pose(now, reach);
        big.pose(now, reach);
        const at = tip(now);
        for (const part of [mask, glass, rim, dot]) set(part, { cx: f(at[0]), cy: f(at[1]) });
        look(big.g, at, at, lean(now));
        set(rim, { "stroke-width": f(1.6 + 1.1 * now.pulse) });
        set(dot, { r: f(2 + 1.1 * now.pulse) });
      },
      body: (now) => ({ at: tip(now), r, push: polar(now.s * TAU, 1) }),
    };
  }

  const overlay = view === "overlay";
  const windows = windowsOf(machine);
  const half = spec.box[0] / 2;
  const seen = RANKS.map((rank) => {
    const { at, r } = overlay ? { at: [0, 0] as Point, r: half } : windows[rank];
    const square = overlay || machine.frame === "square";
    const own = overlay ? () => palette[rank] : (each: Rank) => palette[each];
    const view = dial(
      zoom,
      overlay ? [...RANKS].reverse() : [rank],
      own,
      overlay ? palette[rank] : rank === "second" ? palette.minute : palette[rank],
    );
    const shape = frameOf(at, r, square, {});
    if (overlay) shape.removeAttribute("rx");
    defs.append(el("clipPath", { id: id(rank) }, shape));
    if (!overlay) back.append(frameOf(at, r, square, { fill: palette.surface }));
    const layer = el("g", { "clip-path": `url(#${id(rank)})` }, view.g);
    if (overlay && palette.dark) layer.style.mixBlendMode = "screen";
    if (overlay && rank !== "second") layer.setAttribute("opacity", "0.85");
    front.append(layer);
    const rim = frameOf(at, r, square, {
      fill: "none",
      stroke: rank === "second" ? palette.second : palette.line,
      "stroke-width": 1.4,
    });
    if (!overlay) front.append(rim);
    return { rank, at, view, rim };
  });
  const dot = hub(front);
  const centre = seen[2]!.at;
  set(dot, { cx: f(centre[0]), cy: f(centre[1]) });
  const reach = (rank: Rank) => (overlay ? HANDS[rank] : OWN);

  return {
    paint(now) {
      const turn = clockwise(now);
      for (const { rank, at, view } of seen) {
        view.pose(now, reach);
        const scale = rank === "second" ? lean(now) : zoom;
        look(view.g, at, polar(turn[rank] * TAU, reach(rank)), scale);
      }
      set(dot, { r: f(stroke.second * 0.9 + 1.4 + 1.6 * now.pulse) });
    },
    body: (now) => ({
      at: centre,
      r: stroke.second * 0.9 + 1.4,
      push: polar(now.s * TAU + Math.PI / 2, 1),
    }),
  };
}

/** Three tapes, one a rank, each sixty ticks to the lap. */
function tape(
  machine: Camera,
  { palette, stroke, on, back, front, half }: Parameters<Template<Camera>["draw"]>[1],
): ReturnType<Template<Camera>["draw"]> {
  const give = on("give");
  const reach = half[0];
  /** Along the tape and across it, whichever way it lies. */
  const at = (along: number, over: number): Point =>
    machine.across ? [over, along] : [along, over];
  // At the most zoom there is still a quarter mark in sight, wherever it has got to.
  const rows: Record<Rank, { from: number; to: number; pitch: number }> = {
    hour: { from: -84, to: -44, pitch: 7.5 },
    minute: { from: -32, to: 4, pitch: 7.5 },
    second: { from: 16, to: 84, pitch: 8 },
  };
  /** Where the tick `x` along a tape is seen, or nothing if it is off the end. */
  const seen = (x: number) => {
    if (!machine.drum) return Math.abs(x) <= reach ? x : null;
    const angle = x / reach;
    return Math.abs(angle) < Math.PI / 2 - 0.06 ? Math.sin(angle) * reach : null;
  };

  const tapes = RANKS.map((rank) => {
    const row = rows[rank];
    const edge = (over: number) => {
      const [a, b] = [at(-reach, over), at(reach, over)];
      return `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`;
    };
    const wide = Math.max(1.2, stroke[rank] * 0.55);
    const mark = (width: number, opacity: number) =>
      el("path", { stroke: palette[rank], fill: "none", "stroke-width": f(width), opacity });
    const marks = [mark(wide * 0.6, 0.45), mark(wide, 0.8), mark(wide * 1.35, 1)];
    const pips = el("path", {
      stroke: palette[rank],
      "stroke-width": f(rank === "second" ? 4 : 3),
      "stroke-linecap": "round",
      fill: "none",
    });
    back.append(
      el("path", { d: edge(row.from) + edge(row.to), stroke: palette.line, "stroke-width": 0.8 }),
    );
    front.append(...marks, pips);
    return { rank, ...row, marks, pips };
  });

  // The pointer: a line down all three, and a bead on it where the second is read.
  const [a, b] = [at(0, -84), at(0, 84)];
  const pointer = el("line", {
    x1: f(a[0]),
    y1: f(a[1]),
    x2: f(b[0]),
    y2: f(b[1]),
    stroke: palette.hour,
    "stroke-width": 1.2,
  });
  const spot = at(0, 84);
  const bead = el("circle", { cx: f(spot[0]), cy: f(spot[1]), fill: palette.hour });
  front.append(pointer, bead);

  return {
    paint(now) {
      const turn = clockwise(now);
      for (const { rank, from, to, pitch, marks, pips } of tapes) {
        const nudge = rank === "second" ? 0 : give * 0.12 * ring(now.sf - 0.05, 1.5, 0.5);
        const here = turn[rank] * 60 + nudge;
        const spread = pitch * machine.zoom;
        const span = Math.ceil(((machine.drum ? 1.6 : 1) * reach) / spread) + 1;
        const d = ["", "", ""];
        let dots = "";
        const deep = to - from;
        for (let k = Math.floor(here) - span; k <= here + span; k++) {
          const x = seen((k - here) * spread);
          if (x === null) continue;
          const i = ((k % 60) + 60) % 60;
          const grade = i % 15 === 0 ? 2 : i % 5 === 0 ? 1 : 0;
          // Only the second is read that finely, and three full scales are a chart.
          if (grade === 0 && rank !== "second") continue;
          const long = deep * [0.24, 0.38, 0.52][grade]!;
          const [p, q] = [at(x, from), at(x, from + long)];
          d[grade] += `M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}`;
          // Which quarter it is, in pips: none at the top of the lap, then one,
          // two and three. A scale that cannot say 15 has to say it somehow.
          for (let pip = 0; pip < i / 15 && grade === 2; pip++) {
            const [cx, cy] = at(x, from + long + 5 + pip * deep * 0.09);
            dots += `M${f(cx)} ${f(cy)}h0.01`;
          }
        }
        marks.forEach((mark, i) => set(mark, { d: d[i] || "M0 0" }));
        set(pips, { d: dots || "M0 0" });
      }
      const swell = now.pulse + bump(now.turned, 0.1, 0.5) * give;
      set(bead, { r: f(3 + 1.4 * Math.min(2, swell)) });
    },
    body: () => ({ at: spot, r: 3, push: at(-1, 0) }),
  };
}
