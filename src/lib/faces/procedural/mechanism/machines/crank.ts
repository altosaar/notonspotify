/**
 * Cranks and sliders: one of the classics no kept mirror has. Each rank turns a
 * crank that pushes a piston along a rail on a rod. The crank's pin is where a
 * hand would be, so each wheel can be read as a dial.
 */
import { TAU, bump, ring } from "../../motion.ts";
import { el, set } from "../../mount.ts";
import { round } from "../../seed.ts";
import { RANKS } from "../../skin.ts";
import { f, polar, slider, type Point } from "../drivers.ts";
import type { Now } from "../now.ts";
import type { Crank, Three } from "../spec.ts";
import { TURNING, hairline, turningSpan, type Template } from "../template.ts";

const HALF = 82;
/** Half of each piston, along its rail and across it. */
const ALONG: Three = [8.5, 7, 6];
const ACROSS: Three = [9, 7, 6.5];

/** Each rank's crank: where it is, and which way it pushes. */
export function cranks(machine: Crank): { at: Point; way: number }[] {
  const { throws, layout, flip } = machine;
  if (layout === "radial") {
    const way = flip ? Math.PI : 0;
    return [0, 1, 2].map((i) => ({ at: [0, 0], way: way + (i / 3) * TAU }));
  }
  const room = throws.map((r, i) => Math.max(r + 3, ACROSS[i]! + 2));
  const gap = (2 * HALF - 2 * room.reduce((a, b) => a + b)) / 2;
  let edge = -HALF;
  return throws.map((r, i) => {
    const mid = (edge + room[i]!) * (flip ? -1 : 1);
    edge += 2 * room[i]! + gap;
    return layout === "rows"
      ? { at: [-HALF + r + 2, mid], way: TAU / 4 }
      : { at: [mid, HALF - r - 2], way: 0 };
  });
}

export const crank: Template<Crank> = {
  deal(rng) {
    const layout = rng.pick(["rows", "columns", "radial"] as const);
    const radial = layout === "radial";
    const throws = (
      radial
        ? [rng.range(8, 10), rng.range(12, 14), rng.range(17, 21)]
        : [rng.range(11, 14), rng.range(15, 18), rng.range(24, 28)]
    ).map((r) => round(r, 1)) as Three;
    return {
      machine: {
        kind: "crank",
        layout,
        throws,
        // As long as leaves the piston, at its furthest, just inside the box.
        rods: throws.map((r, i) =>
          round((radial ? HALF : 2 * HALF - r - 2) - r - ALONG[i]! - 1, 1),
        ) as Three,
        wheel: rng.pick(["ring", "disc", "web"] as const),
        piston: rng.pick(["block", "ball", "ring"] as const),
        flip: rng.chance(0.5),
      },
      box: [200, 200],
    };
  },

  traits: (machine) => ({
    machine: "crank",
    layout: machine.layout,
    wheel: machine.wheel,
    piston: machine.piston,
  }),

  gaits: TURNING,
  menu: {
    2: ["settle", "pulse"],
    3: ["give", "wake", "ripple", "glow", "recoil"],
    4: ["tension", "flourish", "cascade", "burst", "stumble"],
  },
  span: (_, spec) => turningSpan(spec),

  draw(machine, { palette, stroke, on, back, front }) {
    const [give, cascade] = [on("give"), on("cascade")];
    const places = cranks(machine);

    const units = RANKS.map((rank, i) => {
      const { at, way } = places[i]!;
      const [r, l] = [machine.throws[i]!, machine.rods[i]!];
      const [along, over] = [ALONG[i]!, ACROSS[i]!];
      const wide = stroke[rank];
      // The rail, as far as the piston goes on it.
      const [a, b] = [polar(way, l - r - along, at), polar(way, l + r + along, at)];
      back.append(
        el("path", {
          d: `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`,
          ...hairline(palette, 1.2),
        }),
        el("circle", {
          cx: f(at[0]),
          cy: f(at[1]),
          r: f(r),
          ...hairline(palette, 1.1),
          ...(machine.wheel === "disc" ? { fill: palette.surface } : {}),
        }),
      );
      const web = el("path", {
        fill: "none",
        stroke: palette[rank],
        "stroke-width": f(wide * 0.8),
        "stroke-linecap": "round",
        opacity: machine.wheel === "web" ? 1 : 0.5,
      });
      const rod = el("line", {
        stroke: palette[rank],
        "stroke-width": f(Math.max(0.9, wide * 0.55)),
        "stroke-linecap": "round",
      });
      const hollow = machine.piston === "ring";
      const paint: Record<string, string | number> = hollow
        ? { fill: palette.bg, stroke: palette[rank], "stroke-width": 2 }
        : { fill: palette[rank] };
      const inset = hollow ? 1 : 0;
      const piston =
        machine.piston === "block"
          ? el("rect", {
              x: f(-over),
              y: f(-along),
              width: f(2 * over),
              height: f(2 * along),
              rx: 1.6,
              ...paint,
            })
          : el("circle", { cx: 0, cy: 0, r: f(along - inset), ...paint });
      const pin = el("circle", { fill: palette[rank] });
      front.append(
        el("circle", { cx: f(at[0]), cy: f(at[1]), r: 1.8, fill: palette.minute }),
        web,
        rod,
        piston,
        pin,
      );
      return { at, way, r, l, web, rod, piston, pin, size: 1.4 + wide * 0.65 };
    });

    const angleOf = (i: number, now: Now) => {
      const nudge = i === 2 ? 0 : (give * 0.5 * ring(now.sf - 0.05 * (2 - i), 1.5, 0.5)) / 60;
      return ([now.h, now.m, now.s][i]! - nudge) * TAU;
    };

    return {
      paint(now) {
        units.forEach(({ at, way, r, l, web, rod, piston, pin, size }, i) => {
          const angle = angleOf(i, now);
          const [x, y] = polar(angle, r, at);
          const end = polar(way, slider(angle - way, r, l), at);
          // The far side of the crank, for balance.
          const back = polar(angle + Math.PI, machine.wheel === "web" ? r * 0.55 : 0, at);
          set(web, { d: `M${f(back[0])} ${f(back[1])}L${f(x)} ${f(y)}` });
          set(rod, { x1: f(x), y1: f(y), x2: f(end[0]), y2: f(end[1]) });
          set(piston, {
            transform: `translate(${f(end[0])} ${f(end[1])}) rotate(${f((way / TAU) * 360)})`,
          });
          const swell = cascade * 0.6 * bump(now.turned - i * 0.14, 0.1, 0.4);
          const own = i === 2 ? 0.45 * now.pulse : 0;
          set(pin, { cx: f(x), cy: f(y), r: f(size * (1 + swell + own)) });
        });
      },
      body(now) {
        const { at, r, way, size } = units[2]!;
        return { at: polar(angleOf(2, now), r, at), r: size, push: polar(way, 1) };
      },
    };
  },
};
