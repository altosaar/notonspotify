/**
 * Balls in a box: metronome. One rule at three time scales — a ball lands once
 * for every one of its unit, and where across the box it lands is how far the
 * unit above it has got.
 *
 * The hour's holds still, somewhere in a hop it takes an hour of playlist over.
 */
import { bump, clamp, lerp, ring, smooth } from "../../motion.ts";
import { el, set } from "../../mount.ts";
import { round, type Rng } from "../../seed.ts";
import { RANKS } from "../../skin.ts";
import { f, hop, through, volley, type Point } from "../drivers.ts";
import type { Now } from "../now.ts";
import type { Bouncers, Three } from "../spec.ts";
import { hairline, type Template } from "../template.ts";

const STAIRS = 6;
/** How much of the second a squashed ball stays on the floor for. */
const DWELL = 0.13;

type Half = [number, number];

/** A lane is a floor of its own, and room over it. */
const lanesOf = (half: Half) => {
  const h = half[1] * 2;
  return [
    { floor: -half[1] + h * 0.26, room: h * 0.26 },
    { floor: -half[1] + h * 0.55, room: h * 0.23 },
    { floor: half[1], room: h * 0.39 },
  ];
};

/** Where the floor is under `x`, and how far above it the box goes. */
export function ground(machine: Bouncers, half: Half, i: number, x: number) {
  const [hx, hy] = half;
  if (machine.floor === "lanes") return lanesOf(half)[i]!;
  let floor = hy;
  if (machine.floor === "stairs") {
    const step = clamp(Math.floor(((x + hx) / (2 * hx)) * STAIRS), 0, STAIRS - 1);
    floor = hy - (STAIRS - 1 - step) * ((hy * 0.95) / (STAIRS - 1));
  }
  if (machine.floor === "bowl") floor = hy - hy * 0.7 * (x / hx) ** 2;
  return { floor, room: floor + hy };
}

/** Where across the box a ball is when it has got `u` of the way. */
export function across(machine: Bouncers, half: Half, i: number, u: number): number {
  const hx = half[0];
  const r = machine.radii[i]!;
  if (machine.floor === "stairs") {
    // Landing clear of the riser it has come down.
    const at = clamp(u, 0, 1) * STAIRS;
    const step = Math.min(STAIRS - 1, Math.floor(at));
    const wide = (2 * hx) / STAIRS;
    return -hx + step * wide + lerp(r + 0.8, Math.max(r + 0.8, wide - r), at - step);
  }
  const x = lerp(-hx + r, hx - r, u);
  return i === 1 && machine.leftward ? -x : x;
}

export const bouncers: Template<Bouncers> = {
  deal(rng: Rng) {
    const floor = rng.weighted([
      ["flat", 3],
      ["stairs", 3],
      ["bowl", 2.5],
      ["lanes", 2],
      ["volley", 2.5],
    ] as const);
    const box: [number, number] =
      floor === "lanes" || floor === "stairs"
        ? [240, 190]
        : rng.pick([
            [240, 170],
            [200, 200],
          ]);
    const base = floor === "stairs" ? rng.range(11, 14) : rng.range(12, 17);
    const ratio = rng.range(1.4, 1.65);
    const radii = [base, base / ratio, base / ratio ** 2].map((r) => round(r, 1)) as Three;
    return {
      machine: {
        kind: "bouncers",
        floor,
        radii,
        height: round(floor === "volley" ? 1 : rng.range(0.55, 0.78), 2),
        ball: rng.weighted([
          ["solid", 3],
          ["ring", 1],
        ] as const),
        leftward: floor !== "stairs" && rng.chance(0.3),
        prints: floor !== "volley" && rng.chance(0.55),
        plumb: floor !== "volley" && rng.chance(0.45),
      },
      box,
    };
  },

  traits: (machine) => ({
    machine: "bouncers",
    floor: machine.floor,
    ball: machine.ball,
    extras:
      [machine.prints && "prints", machine.plumb && "plumb"].filter(Boolean).join("+") || "none",
  }),

  gaits: [["sweep", 1]],
  menu: {
    2: ["squash", "pulse"],
    3: ["give", "wake", "ripple", "glow", "recoil"],
    4: ["tension", "flourish", "cascade", "burst", "stumble"],
  },
  span: () => 0.26,

  draw(machine, { palette, stroke, on, back, front, half }) {
    const [hx, hy] = half;
    const volleying = machine.floor === "volley";
    const [squash, give, flourish, cascade, tension] = [
      on("squash"),
      on("give"),
      on("flourish"),
      on("cascade"),
      on("tension"),
    ];

    const rule = (d: string) => back.append(el("path", { d, ...hairline(palette, 1.2) }));
    if (machine.floor === "lanes")
      for (const { floor } of lanesOf(half)) rule(`M${-hx} ${f(floor)}H${hx}`);
    else if (machine.floor === "stairs") {
      const wide = (2 * hx) / STAIRS;
      let d = "";
      for (let i = 0; i < STAIRS; i++) {
        const { floor } = ground(machine, half, 0, -hx + (i + 0.5) * wide);
        d += `${i ? "L" : "M"}${f(-hx + i * wide)} ${f(floor)}H${f(-hx + (i + 1) * wide)}`;
      }
      rule(d);
    } else if (machine.floor === "bowl") {
      const points = Array.from({ length: 41 }, (_, i): Point => {
        const x = lerp(-hx, hx, i / 40);
        return [x, ground(machine, half, 0, x).floor];
      });
      rule(through(points));
    } else {
      rule(`M${-hx} ${hy}H${hx}`);
      if (volleying) rule(`M${-hx} ${-hy}H${hx}`);
    }

    /** Where the second lands on its nth beat. */
    const landing = (n: number): Point => {
      const x = across(machine, half, 2, n / 60);
      return [x, ground(machine, half, 2, x).floor];
    };
    const prints = Array.from({ length: machine.prints ? 60 : 0 }, (_, n) => {
      const [x, y] = landing(n);
      return el("circle", { cx: f(x), cy: f(y), r: 1, fill: palette.second, opacity: 0 });
    });
    back.append(...prints);

    const plumbs = [0, 1].map(() =>
      el("path", { ...hairline(palette), "stroke-dasharray": "1 2.8" }),
    );
    if (machine.plumb) back.append(...plumbs);

    const balls = RANKS.map((rank, i) => {
      const hollow = machine.ball === "ring" && i < 2;
      const wide = hollow ? Math.min(stroke[rank], machine.radii[i]! * 0.4) : 0;
      const ball = el("ellipse", {
        fill: hollow ? palette.bg : palette[rank],
        // A solid one is cut out of what it passes in front of.
        stroke: hollow ? palette[rank] : palette.bg,
        "stroke-width": hollow ? f(wide) : i === 2 ? 0 : 1.6,
      });
      front.append(ball);
      return { ball, wide };
    });

    /** The second's: its middle, and how it is stretched. */
    const second = (now: Now) => {
      const r = machine.radii[2];
      // A ball that squashes needs a moment on the floor to do it in.
      const dwell = squash > 0 ? DWELL : 0;
      let u = clamp((now.sf - dwell) / (1 - dwell));
      const flat = squash > 0 ? Math.sin(Math.PI * clamp(now.sf / DWELL)) : 0;

      const home = now.eased && now.n === 59;
      const a = landing(now.n);
      const b = landing(home || now.n === 59 ? (home ? 0 : 60) : now.n + 1);
      const x = home ? lerp(a[0], b[0], smooth(u)) : lerp(a[0], b[0], u);
      const { room } = ground(machine, half, 2, x);
      let y: number;
      if (volleying) {
        y = hy - r - (2 * hy - 2 * r) * volley(now.count, u, now.eased);
      } else {
        // Two hops for one, now and then: it is on the floor for the beat either way.
        let share = 1;
        if (now.rare && !home) {
          share = u < 0.62 ? 1 : 0.35;
          u = u < 0.62 ? u / 0.62 : (u - 0.62) / 0.38;
        }
        const top = Math.max(0, Math.min(room, a[1] + hy, b[1] + hy) - 2 * r - 2);
        // The room kept back is for the one high bounce, and what builds to it.
        const high =
          flourish > 0 && now.turned > 0
            ? 1
            : Math.min(1, machine.height * (1 + 0.22 * tension * now.mf ** 2));
        y = lerp(a[1], b[1], u) - r - top * high * share * hop(u, now.eased);
        // Over the edge of a stair and not through it.
        y = Math.min(y, ground(machine, half, 2, x).floor - r);
      }
      const speed = Math.abs(1 - 2 * u) * (1 - smooth(now.sf, 0.9, 1)) * smooth(now.sf, DWELL, 0.3);
      const tall = 1 - squash * 0.3 * flat + squash * 0.16 * speed;
      const lift = volleying && now.count % 2 === 1 ? -1 : 1;
      return { x, y: y + lift * squash * 0.3 * flat * r, rx: r / Math.sqrt(tall), ry: r * tall, r };
    };

    /** The other two: on their own hops, and jolted by the second landing. */
    const slow = (i: 0 | 1, now: Now): Point => {
      const r = machine.radii[i];
      const units = i === 0 ? now.h * 12 : now.m * 60;
      const [n, u] = [Math.floor(units + 1e-9), Math.max(0, units - Math.floor(units + 1e-9))];
      const x = across(machine, half, i, i === 0 ? now.h : now.m);
      const { floor, room } = ground(machine, half, i, x);
      const span = Math.max(0, room - 2 * r - 6);
      // Always under gravity: where they are is a reading, so no rung may move it.
      const up = volleying ? volley(n, u, true) : 0.8 * hop(u, true);
      const jolt =
        give * 1.5 * Math.max(0, ring(now.sf - 0.05 * (2 - i), 1.5, 0.5)) +
        cascade * 5 * bump(now.turned - 0.14 * (2 - i), 0.12, 0.4);
      const y = floor - r - span * up;
      return [x, Math.max(floor - room + r, y - jolt)];
    };

    return {
      paint(now) {
        for (const i of [0, 1] as const) {
          const [x, y] = slow(i, now);
          const r = f(machine.radii[i] - balls[i]!.wide / 2);
          set(balls[i]!.ball, { cx: f(x), cy: f(y), rx: r, ry: r });
          if (machine.plumb) {
            const { floor } = ground(machine, half, i, x);
            set(plumbs[i]!, { d: `M${f(x)} ${f(Math.min(floor, y))}V${f(floor)}` });
          }
        }
        const { x, y, rx, ry } = second(now);
        const swell = 1 + 0.22 * Math.min(1.4, now.pulse);
        set(balls[2]!.ball, { cx: f(x), cy: f(y), rx: f(rx * swell), ry: f(ry * swell) });
        // One for each landing this minute. They go as the ball goes back over them.
        const left = now.eased && now.n === 59 ? 59 * (1 - smooth(now.sf)) : now.n;
        prints.forEach((print, n) => set(print, { opacity: n <= left ? 0.55 : 0 }));
      },
      body(now) {
        const { x, y, r } = second(now);
        return { at: [x, y], r, push: [0, volleying && now.count % 2 === 1 ? -1 : 1] };
      },
    };
  },
};
