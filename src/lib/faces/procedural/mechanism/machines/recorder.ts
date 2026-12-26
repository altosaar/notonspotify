/**
 * A machine that keeps a record of itself: ufo-radar-ii. Either a point going
 * round a dial has its height and its breadth drawn out as waves on a strip, or
 * a disc rolls round a rim with a pen in it, and draws one closed figure a
 * minute.
 *
 * Nothing is recorded. Where the pen was is where it would be, asked earlier.
 */
import { TAU, bump, lerp, ring, smooth } from "../../motion.ts";
import { el, set } from "../../mount.ts";
import { round } from "../../seed.ts";
import { f, polar, roll, through, type Point } from "../drivers.ts";
import type { Now } from "../now.ts";
import type { Recorder } from "../spec.ts";
import { TURNING, hairline, turningSpan, type Template } from "../template.ts";

type Draw = Template<Recorder>["draw"];

const STEPS = 360;

/** The pen's rim and disc: as big as leaves room for what is round them. */
export function gear(machine: Recorder) {
  const [a, b] = machine.teeth;
  const R = machine.outside ? 80 / (1 + (b / a) * (1 + machine.pen)) : 75;
  const r = (R * b) / a;
  return { R, r, ...roll(R, r, machine.outside) };
}

/** Where the pen and its disc are, `u` of the way through the figure. */
export function penAt(machine: Recorder, u: number): { disc: Point; pen: Point } {
  const { r, orbit, spin } = gear(machine);
  const lap = u * machine.teeth[1] * TAU;
  const disc = polar(lap, orbit);
  return { disc, pen: polar(lap * spin, r * machine.pen, disc) };
}

export const recorder: Template<Recorder> = {
  deal(rng) {
    const record = rng.weighted([
      ["pen", 3],
      ["strip", 2],
    ] as const);
    const charts = rng.pick(["right", "below", "both"] as const);
    const outside = rng.chance(0.35);
    const teeth = rng.pick<[number, number]>(
      outside
        ? [
            [3, 1],
            [4, 1],
            [5, 1],
            [5, 2],
            [7, 2],
            [7, 3],
          ]
        : [
            [3, 1],
            [4, 1],
            [5, 1],
            [6, 1],
            [5, 2],
            [7, 2],
            [7, 3],
            [8, 3],
            [9, 4],
          ],
    );
    const strip = record === "strip";
    return {
      machine: {
        kind: "recorder",
        record,
        charts,
        tell: strip ? rng.pick(["hands", "moons"] as const) : outside ? "hands" : "moons",
        teeth,
        outside,
        pen: round(rng.range(0.6, 1), 2),
      },
      box: strip
        ? ({ right: [240, 130], below: [130, 240], both: [200, 200] }[charts] as [number, number])
        : [200, 200],
    };
  },

  traits: (machine) => ({
    machine: "recorder",
    record: machine.record,
    ...(machine.record === "pen"
      ? { figure: `${machine.teeth.join("/")} ${machine.outside ? "outside" : "inside"}` }
      : { charts: machine.charts, tell: machine.tell }),
  }),

  gaits: TURNING,
  menu: {
    2: ["settle", "pulse"],
    3: ["give", "ripple", "glow", "recoil"],
    4: ["tension", "cascade", "flourish", "burst"],
  },
  span: (_, spec) => turningSpan(spec),
  draw: (machine, bench) =>
    machine.record === "pen" ? pen(machine, bench) : strip(machine, bench),
};

/** The hour and the minute, which keep no record: hands on a dial, or beads on
 *  its rim. */
function tellers(
  machine: Recorder,
  { palette, stroke, on, spec }: Parameters<Draw>[1],
  at: Point,
  R: number,
) {
  const [give, cascade] = [on("give"), on("cascade")];
  const hands = machine.tell === "hands";
  const parts = (["hour", "minute"] as const).map((rank, i) => ({
    rank,
    late: i * 0.14,
    size: 2.2 + stroke[rank] * 0.95,
    mark: hands
      ? el("line", {
          x1: f(at[0]),
          y1: f(at[1]),
          stroke: palette[rank],
          "stroke-width": f(stroke[rank]),
          "stroke-linecap": spec.stroke.cap,
        })
      : el("circle", { fill: palette[rank], stroke: palette.bg, "stroke-width": 1.4 }),
  }));
  return {
    marks: parts.map((p) => p.mark).reverse(),
    pose(now: Now) {
      for (const { rank, mark, size, late } of parts) {
        const nudge = (give * 0.35 * ring(now.sf - late * 0.4, 1.5, 0.5)) / 60;
        const angle = ((rank === "hour" ? now.h : now.m) - nudge) * TAU;
        const swell = cascade * 0.3 * bump(now.turned - late, 0.1, 0.4);
        if (hands) {
          const [x2, y2] = polar(angle, R * (rank === "hour" ? 0.5 : 0.78) * (1 + 0.3 * swell), at);
          set(mark, { x2: f(x2), y2: f(y2) });
        } else {
          const [cx, cy] = polar(angle, R, at);
          set(mark, { cx: f(cx), cy: f(cy), r: f(size * (1 + swell)) });
        }
      }
    },
  };
}

const pen: Draw = (machine, bench) => {
  const { palette, stroke, back, front } = bench;
  const { R, r } = gear(machine);

  const figure = Array.from({ length: STEPS + 1 }, (_, i) => penAt(machine, i / STEPS).pen);
  // How much ink it has taken to get to each point: a dash that long is the
  // figure so far, and setting it is one attribute a frame.
  const ink = [0];
  for (let i = 1; i <= STEPS; i++) {
    const [p, q] = [figure[i - 1]!, figure[i]!];
    ink.push(ink[i - 1]! + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const inkAt = (u: number) => {
    const x = Math.min(1, Math.max(0, u)) * STEPS;
    const i = Math.min(STEPS - 1, Math.floor(x));
    return lerp(ink[i]!, ink[i + 1]!, x - i);
  };
  const whole = ink[STEPS]! + 1;

  const d = through(figure);
  const drawn = el("path", {
    d,
    fill: "none",
    stroke: palette.second,
    "stroke-width": f(Math.max(1.2, stroke.second * 0.8)),
    "stroke-linejoin": "round",
  });
  const disc = el("circle", { r: f(r - 0.5), ...hairline(palette, 1.1) });
  const arm = el("line", { stroke: palette.minute, "stroke-width": 1, "stroke-linecap": "round" });
  const hub = el("circle", { r: 1.6, fill: palette.minute });
  const nib = el("circle", { fill: palette.second });
  const others = tellers(machine, bench, [0, 0], R);
  back.append(
    el("circle", { cx: 0, cy: 0, r: f(R), ...hairline(palette, 1.1) }),
    el("path", { d, ...hairline(palette, 0.8) }),
    drawn,
  );
  front.append(disc, arm, hub, ...others.marks, nib);
  const size = 1.8 + stroke.second * 0.7;

  // The figure is drawn once a minute and wiped, so the last second of it is the
  // wiping: the start of the line catches the pen up.
  const ends = (now: Now) => {
    const head = now.along;
    const tail = now.eased && now.n === 59 ? head * smooth(now.sf, 0.25, 1) : 0;
    return [tail, head] as const;
  };

  return {
    paint(now) {
      const [tail, head] = ends(now);
      const [from, to] = [inkAt(tail), inkAt(head)];
      set(drawn, {
        "stroke-dasharray": `0 ${f(from)} ${f(to - from)} ${f(whole)}`,
        opacity: to - from > 0 ? 1 : 0,
      });
      const { disc: at, pen: tip } = penAt(machine, now.s);
      set(disc, { cx: f(at[0]), cy: f(at[1]) });
      set(hub, { cx: f(at[0]), cy: f(at[1]) });
      set(arm, { x1: f(at[0]), y1: f(at[1]), x2: f(tip[0]), y2: f(tip[1]) });
      set(nib, { cx: f(tip[0]), cy: f(tip[1]), r: f(size * (1 + 0.45 * now.pulse)) });
      others.pose(now);
    },
    body(now) {
      const { disc: at, pen: tip } = penAt(machine, now.s);
      const l = Math.hypot(at[0], at[1]) || 1;
      return { at: tip, r: size, push: [at[0] / l, at[1] / l] };
    },
  };
};

const strip: Draw = (machine, bench) => {
  const { palette, stroke, back, front, half } = bench;
  const moons = machine.tell === "moons";
  const [hx, hy] = half;
  const both = machine.charts === "both";
  const right = both || machine.charts === "right";
  const below = both || machine.charts === "below";
  /** Room round the dial, for beads to ride in. */
  const pad = moons ? 3 + stroke.hour : 2;
  const R = both ? 35 - pad / 2 : Math.min(hx, hy) - pad;
  const dial: Point = both
    ? [-hx + R + pad, -hy + R + pad]
    : right
      ? [-hx + R + pad, 0]
      : [0, -hy + R + pad];
  const gap = pad + 8;

  /** Turned a quarter, one chart is the other. */
  const charts = [
    ...(right ? [{ level: true, from: dial[0] + R + gap, to: hx }] : []),
    ...(below ? [{ level: false, from: dial[1] + R + gap, to: hy }] : []),
  ].map((chart, i) => {
    const line = (opacity: number) =>
      el("path", {
        fill: "none",
        stroke: palette.second,
        "stroke-width": f(Math.max(1.2, stroke.second * (i ? 0.6 : 0.85))),
        "stroke-linejoin": "round",
        "stroke-linecap": "round",
        opacity,
      });
    const parts = {
      now: line(i ? 0.7 : 1),
      then: line(0.24),
      link: el("line", { ...hairline(palette, 0.9), "stroke-dasharray": "1.5 2.5" }),
      head: el("circle", { fill: palette.second }),
    };
    const { level, from, to } = chart;
    const axis = level
      ? `M${f(from)} ${f(dial[1])}H${f(to)}`
      : `M${f(dial[0])} ${f(from)}V${f(to)}`;
    back.append(el("path", { d: axis, ...hairline(palette) }), parts.link, parts.then, parts.now);
    front.append(parts.head);
    return { ...chart, ...parts };
  });

  const others = tellers(machine, bench, dial, R);
  const arm = el("line", {
    x1: f(dial[0]),
    y1: f(dial[1]),
    stroke: palette.second,
    "stroke-width": f(Math.max(0.9, stroke.second * 0.6)),
    "stroke-linecap": "round",
  });
  const point = el("circle", { fill: palette.second });
  back.append(el("circle", { cx: f(dial[0]), cy: f(dial[1]), r: f(R), ...hairline(palette, 1.1) }));
  front.append(
    ...others.marks,
    arm,
    el("circle", { cx: f(dial[0]), cy: f(dial[1]), r: 2, fill: palette.hour }),
    point,
  );
  const size = Math.min(1.7 + stroke.second * 0.7, 4);

  return {
    paint(now) {
      const at = polar(now.s * TAU, R, dial);
      others.pose(now);
      set(arm, { x2: f(at[0]), y2: f(at[1]) });
      set(point, { cx: f(at[0]), cy: f(at[1]), r: f(size * (1 + 0.4 * now.pulse)) });
      // A minute of it, newest next to the dial. What this minute has drawn is
      // bright and what is left of the last one is not.
      const age = now.along * 60;
      const old = Math.min(60, now.minute * 60 + age);
      // As the minute turns this one becomes the last one. With mass, the bright
      // stretch is wound back to the head through the last second, going dim behind
      // it, and there is none left of it by the turn.
      const lit = now.eased && now.n === 59 ? age * (1 - smooth(now.sf)) : age;
      for (const { level, from, to, now: fresh, then, link, head } of charts) {
        const spot = (seconds: number): Point => {
          const p = polar((now.s - seconds / 60) * TAU, R, dial);
          const run = lerp(from, to, seconds / 60);
          return level ? [run, p[1]] : [p[0], run];
        };
        const stretch = (a: number, b: number) => {
          const points = [spot(a)];
          for (let s = Math.floor(a) + 1; s < b; s++) points.push(spot(s));
          return through([...points, spot(b)]);
        };
        set(fresh, { d: stretch(0, lit) });
        set(then, { d: old > lit ? stretch(lit, old) : "M0 0" });
        const tip = spot(0);
        set(head, { cx: f(tip[0]), cy: f(tip[1]), r: f(size * 0.7 * (1 + 0.4 * now.pulse)) });
        set(link, { x1: f(at[0]), y1: f(at[1]), x2: f(tip[0]), y2: f(tip[1]) });
      }
    },
    body: (now) => ({
      at: polar(now.s * TAU, R, dial),
      r: size,
      push: polar(now.s * TAU + Math.PI / 2, 1),
    }),
  };
};
