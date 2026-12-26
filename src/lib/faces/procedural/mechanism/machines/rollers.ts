/**
 * Discs rolling on a rim without slipping: osculated. Where a disc touches is
 * the time; the mark on it turns at the rate rolling demands.
 */
import { TAU, bump, ring } from "../../motion.ts";
import { el, set } from "../../mount.ts";
import { round } from "../../seed.ts";
import { RANKS } from "../../skin.ts";
import { f, polar, roll, type Point } from "../drivers.ts";
import type { Now } from "../now.ts";
import type { Rollers, Three } from "../spec.ts";
import { TURNING, hairline, turningSpan, type Template } from "../template.ts";

const RIM = 82;

/**
 * Where each disc's centre is, where it touches, and the angle of its mark. The
 * mark is back where it began after a lap only if the rim is a whole number of
 * times the disc, or for `nested` a half and the mark is a line right across.
 */
export function rolled(machine: Rollers, now: Pick<Now, "h" | "m" | "s">) {
  const turns: Three = [now.h, now.m, now.s];
  const outside = machine.track === "outside";
  let frame: Point = [0, 0];
  return turns.map((t, i) => {
    const angle = t * TAU;
    const [R, r] = [machine.rims[i]!, machine.radii[i]!];
    const { orbit, spin } = roll(R, r, outside);
    const at = polar(angle, orbit, frame);
    const touch = polar(angle, R, frame);
    if (machine.track === "nested") frame = at;
    return { at, touch, angle, mark: angle * spin, r };
  });
}

export const rollers: Template<Rollers> = {
  deal(rng) {
    const track = rng.weighted([
      ["inside", 4],
      ["outside", 2.5],
      ["lanes", 2.5],
      ["nested", 2.5],
    ] as const);
    let rims: Three;
    let radii: Three;
    if (track === "inside") {
      const k = rng.pick([
        [2, 4, 8],
        [2, 3, 6],
        [3, 5, 9],
        [3, 6, 10],
        [2, 5, 7],
      ]);
      rims = [RIM, RIM, RIM];
      radii = k.map((n) => round(RIM / n, 3)) as Three;
    } else if (track === "outside") {
      const k = rng.pick([
        [2, 3, 6],
        [2, 4, 7],
        [3, 5, 8],
        [2, 3, 4],
      ]);
      const R = round(RIM / (1 + 2 / k[0]!), 3);
      rims = [R, R, R];
      radii = k.map((n) => round(R / n, 3)) as Three;
    } else if (track === "lanes") {
      const [a, b, c] = rng.pick([
        [2, 5, 9],
        [2, 6, 11],
        [3, 5, 8],
      ]);
      rims = [30, 55, RIM];
      radii = [30 / a!, 55 / b!, round(RIM / c!, 3)];
    } else {
      const last = rng.pick([1 / 2, 1 / 3]);
      rims = [RIM, round((RIM * 2) / 3, 3), round((RIM * 4) / 9, 3)];
      radii = [rims[1], rims[2], round(rims[2] * last, 3)];
    }
    const disc =
      track === "nested"
        ? rng.pick(["glass", "ring"] as const)
        : rng.pick(["glass", "solid", "ring", "spoked"] as const);
    return {
      machine: {
        kind: "rollers",
        track,
        rims,
        radii,
        disc,
        spokes: disc === "spoked" ? rng.int(3, 6) : 1,
        marks: track === "inside" ? rng.pick([0, 4, 12] as const) : 0,
      },
      box: [200, 200],
    };
  },

  traits: (machine) => ({
    machine: "rollers",
    track: machine.track,
    disc: machine.disc,
    ratios: machine.radii.map((r, i) => f(round(machine.rims[i]! / r, 1))).join(":"),
  }),

  gaits: TURNING,
  menu: {
    2: ["settle", "pulse", "wobble"],
    3: ["give", "wake", "ripple", "glow", "recoil"],
    4: ["tension", "flourish", "cascade", "burst", "stumble"],
  },
  span: (_, spec) => turningSpan(spec),

  draw(machine, { palette, stroke, on, back, front }) {
    const { track, disc, spokes } = machine;
    const [give, wobble, cascade] = [on("give"), on("wobble"), on("cascade")];
    const outside = track === "outside";

    // Nested, each disc is the next one's rim and only the first needs drawing.
    const rims = track === "lanes" ? machine.rims : [machine.rims[0]];
    back.append(
      ...rims.map((r) =>
        el("circle", {
          cx: 0,
          cy: 0,
          r: f(r),
          ...hairline(palette, 0.9),
          ...(outside ? { fill: palette.surface } : {}),
        }),
      ),
      ...Array.from({ length: machine.marks }, (_, i) => {
        const [cx, cy] = polar((i / machine.marks) * TAU, RIM);
        const major = i % (machine.marks / 4) === 0;
        return el("circle", { cx: f(cx), cy: f(cy), r: major ? 1.7 : 1.1, fill: palette.line });
      }),
    );
    if (palette.dark && disc === "glass") front.style.mixBlendMode = "screen";

    const discs = RANKS.map((rank, i) => {
      const r = machine.radii[i]!;
      const line = Math.min(stroke[rank] * (disc === "ring" ? 0.9 : 0.42), r * 0.3);
      const body = el("circle", {
        // Its stroke is inside it, so that it touches the rim and does not cross.
        r: f(r - line / 2),
        fill: disc === "solid" ? palette[rank] : disc === "glass" ? palette[rank] : "none",
        "fill-opacity": disc === "glass" ? 0.13 : 1,
        stroke: palette[rank],
        "stroke-width": f(line),
      });
      const ink = disc === "solid" ? palette.bg : palette[rank];
      const spoke = el("path", {
        fill: "none",
        stroke: ink,
        "stroke-width": f(Math.max(0.7, Math.min(line, 1.6))),
        "stroke-linecap": "round",
        opacity: disc === "solid" ? 1 : 0.75,
      });
      const node = el("circle", { fill: ink });
      front.append(body, spoke, node);
      return { r, line, body, spoke, node };
    });

    const posed = (now: Now) => {
      const nudge = (give * 0.5 * ring(now.sf - 0.05, 1.5, 0.5)) / 60;
      return rolled(machine, { h: now.h - nudge * 0.5, m: now.m - nudge, s: now.s });
    };

    return {
      paint(now) {
        posed(now).forEach(({ at, mark, r }, i) => {
          const { body, spoke, node, line } = discs[i]!;
          const last = i === 2;
          const swell = cascade * bump(now.turned - i * 0.14, 0.1, 0.4);
          // Only the second's mark goes on rocking when the disc has stopped.
          const angle = mark + (last ? wobble * now.boost * 0.42 * ring(now.sf, 2.5, 0.7) : 0);
          set(body, { cx: f(at[0]), cy: f(at[1]) });
          const out = r - line - (disc === "solid" ? r * 0.18 : 0);
          let d = "";
          const count = track === "nested" ? 2 : spokes;
          for (let k = 0; k < count; k++) {
            const [x, y] = polar(angle + (k / count) * TAU, out, at);
            d += `M${f(at[0])} ${f(at[1])}L${f(x)} ${f(y)}`;
          }
          set(spoke, { d });
          const size = Math.min(r * 0.2, 1.1 + r * 0.05);
          const [x, y] = polar(angle, track === "nested" ? 0 : out - size * 0.6, at);
          set(node, {
            cx: f(x),
            cy: f(y),
            r: f(size * (1 + 0.7 * swell + (last ? 0.8 * now.pulse : 0))),
          });
        });
      },
      body(now) {
        const { at, angle, r } = posed(now)[2]!;
        return { at, r, push: polar(angle, 1) };
      },
    };
  },
};
