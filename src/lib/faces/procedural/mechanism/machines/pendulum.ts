/**
 * A body that swings on the beat, with the slower ranks riding its rod. A swing
 * keeps the seconds but does not tell them, so something here counts it too: an
 * escape wheel that lets one tooth by each time, a pip going round in the bob,
 * or a pivot that travels along a rail and back.
 */
import { TAU, bump, lerp, ring, smooth } from "../../motion.ts";
import { el, set } from "../../mount.ts";
import { round } from "../../seed.ts";
import type { Rank } from "../../types.ts";
import { f, polar, swing, through, type Point } from "../drivers.ts";
import { rail, type Now } from "../now.ts";
import type { Pendulum } from "../spec.ts";
import { hairline, type Template } from "../template.ts";

const HALF = 84;
const WHEEL = 17;
const TEETH = 30;
/** How far each way a travelling pivot goes. */
const TRAVEL = 36;
const RAD = Math.PI / 180;

/** How high the pivot is, for a machine hung from it. */
const pivotOf = (count: Pendulum["count"]) => -HALF + (count === "escapement" ? WHEEL : 3);

/** The widest swing, in degrees, that keeps a bob in the box. */
export function widest(m: Pick<Pendulum, "hang" | "count" | "rod" | "bob">): number {
  const room = HALF - m.bob - (m.count === "travel" ? TRAVEL : 0);
  for (let a = 34; a > 0; a -= 0.5) if (out(m, a) <= room) return a;
  return 1;
}
const out = (m: Pick<Pendulum, "hang" | "rod">, degrees: number) =>
  m.hang === "double"
    ? (m.rod / 2) * (Math.sin(degrees * RAD) + Math.sin(1.7 * degrees * RAD))
    : m.rod * Math.sin(degrees * RAD);

/** The pivot, the elbow (half way, unless it bends there) and the bob. */
export function hung(machine: Pendulum, now: Now) {
  const up = machine.hang === "inverted" ? -1 : 1;
  const lean = swing(now.count, now.sf, now.eased) * machine.swing * RAD;
  const pivot: Point = [
    machine.count === "travel" ? lerp(-TRAVEL, TRAVEL, rail(now)) : 0,
    up * pivotOf(machine.count),
  ];
  // Clockwise from twelve; hanging is half a turn from that.
  const at = (a: number) => (up > 0 ? Math.PI - a : a);
  const upper = at(lean);
  const lower = at(machine.hang === "double" ? lean * 1.7 : lean);
  const elbow = polar(upper, machine.rod / 2, pivot);
  return { pivot, elbow, bob: polar(lower, machine.rod / 2, elbow), upper, lower, lean, up };
}

export const pendulum: Template<Pendulum> = {
  deal(rng) {
    const hang = rng.weighted([
      ["hung", 5],
      ["inverted", 3],
      ["double", 2.5],
    ] as const);
    const count =
      hang === "double"
        ? rng.pick(["escapement", "bob"] as const)
        : rng.pick(["escapement", "bob", "travel"] as const);
    const bob = round(count === "bob" ? rng.range(15, 20) : rng.range(8, 14), 1);
    const full = HALF - pivotOf(count) - bob;
    const rod = round(full * (hang === "double" ? 1 : rng.range(0.86, 1)), 1);
    const most = Math.floor(widest({ hang, count, rod, bob }));
    return {
      machine: {
        kind: "pendulum",
        hang,
        count,
        swing: round(Math.min(most, rng.range(15, 28)), 1),
        rod,
        bob,
        weights: rng.pick(["pills", "collars", "beads"] as const),
        guide: hang === "double" ? "none" : rng.pick(["dashed", "solid", "none"] as const),
      },
      box: [200, 200],
    };
  },

  traits: (machine) => ({
    machine: "pendulum",
    hang: machine.hang,
    count: machine.count,
    weights: machine.weights,
    guide: machine.guide,
  }),

  // It has no choice.
  gaits: [["sweep", 1]],
  menu: {
    2: ["pulse", "flex", "give"],
    3: ["wake", "ripple", "glow", "recoil", "give"],
    4: ["tension", "flourish", "cascade", "burst"],
  },
  span: () => 0.32,

  draw(machine, { palette, stroke, on, back, front }) {
    const { bob: size, rod } = machine;
    const [flex, give, flourish, cascade] = [on("flex"), on("give"), on("flourish"), on("cascade")];
    const up = machine.hang === "inverted" ? -1 : 1;
    const py = up * pivotOf(machine.count);

    const guide = el("path", {
      ...hairline(palette, 1),
      "stroke-linecap": "round",
      ...(machine.guide === "dashed" ? { "stroke-dasharray": "1.5 4.5" } : {}),
    });
    if (machine.guide !== "none") back.append(guide);
    const wheel = el("path", { ...hairline(palette, 1.1), fill: palette.surface });
    const tooth = el("path", {
      stroke: palette.second,
      "stroke-width": 2,
      "stroke-linecap": "round",
    });
    if (machine.count === "escapement") back.append(wheel, tooth);
    else if (machine.count === "travel") {
      back.append(
        el("path", {
          d: `M${-TRAVEL} ${f(py)}H${TRAVEL}`,
          ...hairline(palette, 2),
          "stroke-linecap": "round",
        }),
      );
    } else {
      back.append(
        el("path", {
          d: `M-14 ${f(py - up * 1.5)}H14`,
          ...hairline(palette, 2.6),
          "stroke-linecap": "round",
        }),
      );
    }

    const arm = el("path", {
      fill: "none",
      stroke: palette.line,
      "stroke-width": 2.2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    const pin = el("circle", { r: 3, fill: palette.minute });
    const ball = el("circle", {
      fill: machine.count === "bob" ? palette.bg : palette.second,
      stroke: palette.second,
      "stroke-width": machine.count === "bob" ? 2.2 : 0,
    });
    const pip = el("circle", { r: f(size * 0.2), fill: palette.second });
    const weights = (["hour", "minute"] as const).map((rank) => {
      const mark = el("path", {
        stroke: palette[rank],
        "stroke-linecap": "round",
        "stroke-width": machine.weights === "collars" ? stroke[rank] * 1.7 : stroke[rank] * 2.6,
      });
      // A cut round it, so that two on the same stretch of rod stay two.
      const cut = el("path", {
        stroke: palette.bg,
        "stroke-linecap": "round",
        "stroke-width": f(Number(mark.getAttribute("stroke-width")) + 2.4),
      });
      return { rank, mark, cut };
    });
    front.append(arm, ...weights.flatMap((w) => [w.cut, w.mark]), ball, pin);
    if (machine.count === "bob") front.append(pip);

    /** A weight's place on the rod: as a length of it from the pivot. */
    const clear = machine.count === "escapement" ? WHEEL + 9 : 13;
    const slide = (rank: Rank, now: Now) => {
      const phase = rank === "hour" ? now.h : now.m;
      const late = rank === "hour" ? 0 : 0.16;
      const jig =
        give * 1.6 * ring(now.sf - late, 2, 0.6) + cascade * 9 * ring(now.turned - late, 1, 0.7);
      return lerp(clear, rod - size - 9, phase) + jig;
    };

    return {
      paint(now) {
        const { pivot, elbow, bob, upper, lower } = hung(machine, now);
        // The rod trails the swing: most where it is fastest, not at all at the
        // ends of it.
        const speed = Math.sin(Math.PI * now.sf) * (now.count % 2 === 0 ? 1 : -1);
        const bend = machine.hang === "double" ? 0 : flex * now.boost * 3.4 * speed;
        const middle: Point = [elbow[0] + bend, elbow[1]];
        set(arm, {
          d:
            machine.hang === "double"
              ? through([pivot, elbow, bob])
              : `M${f(pivot[0])} ${f(pivot[1])}Q${f(middle[0])} ${f(middle[1])} ${f(bob[0])} ${f(bob[1])}`,
        });
        set(pin, { cx: f(pivot[0]), cy: f(pivot[1]) });
        const swell = 1 + Math.min(0.16, 0.09 * now.pulse);
        set(ball, {
          cx: f(bob[0]),
          cy: f(bob[1]),
          r: f((machine.count === "bob" ? size - 1.1 : size) * swell),
        });

        for (const { rank, mark, cut } of weights) {
          const l = slide(rank, now);
          const inner = l <= rod / 2;
          const angle = inner ? upper : lower;
          const t = l / rod;
          const [x, y] = inner ? polar(upper, l, pivot) : polar(lower, l - rod / 2, elbow);
          // On the curve the rod bends in.
          const at: Point = [x + bend * 2 * t * (1 - t), y];
          const wide = stroke[rank] * (machine.weights === "pills" ? 3 : 2.3);
          const side = rank === "hour" ? -1 : 1;
          const [a, b] =
            machine.weights === "pills"
              ? [side * stroke[rank] * 1.5, side * (stroke[rank] * 1.5 + wide)]
              : machine.weights === "collars"
                ? [-wide, wide]
                : [0, 0.01];
          const across = angle + Math.PI / 2;
          const flip = up > 0 ? -1 : 1;
          const d = through([polar(across, a * flip, at), polar(across, b * flip, at)]);
          set(mark, { d });
          set(cut, { d });
        }

        if (machine.guide !== "none") {
          const a = machine.swing * RAD;
          const to = (side: number) => polar(up > 0 ? Math.PI - side * a : side * a, rod, pivot);
          const [l, r] = [to(-1), to(1)];
          set(guide, {
            d: `M${f(l[0])} ${f(l[1])}A${f(rod)} ${f(rod)} 0 0 ${up > 0 ? 0 : 1} ${f(r[0])} ${f(r[1])}`,
          });
        }

        const lap = flourish > 0 ? smooth(now.turned / 0.9) : 0;
        if (machine.count === "escapement") {
          // One tooth in two swings, let go as the swing passes the middle.
          const past = now.eased ? smooth(now.sf, 0.35, 0.6) : 0;
          const angle = ((now.n + past) / 60 + lap) * TAU;
          const points: Point[] = [];
          for (let i = 0; i < TEETH; i++) {
            const a = angle + (i / TEETH) * TAU;
            points.push(
              polar(a, WHEEL, pivot),
              polar(a + (0.75 / TEETH) * TAU, WHEEL - 3.4, pivot),
            );
          }
          set(wheel, { d: through(points, true) });
          set(tooth, { d: through([polar(angle, 6.5, pivot), polar(angle, WHEEL - 5, pivot)]) });
        }
        if (machine.count === "bob") {
          const [x, y] = polar((now.along + lap) * TAU, size * 0.6, bob);
          const more = 0.35 * bump(now.turned, 0.1, 0.5) * cascade;
          set(pip, { cx: f(x), cy: f(y), r: f(size * 0.2 * (1 + more)) });
        }
      },
      body(now) {
        const { bob, lean } = hung(machine, now);
        return { at: bob, r: size, push: [Math.sign(lean) * up || 1, 0] };
      },
    };
  },
};
