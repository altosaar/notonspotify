/**
 * Arms hung tip to tail, each turning on the end of the last: precession. With
 * the arms taken away and the joints made bodies it is an orrery.
 */
import { TAU, bump, ring } from "../../motion.ts";
import { el, set } from "../../mount.ts";
import { round } from "../../seed.ts";
import type { Rank } from "../../types.ts";
import { f, polar, through, type Point } from "../drivers.ts";
import type { Now } from "../now.ts";
import type { Chain } from "../spec.ts";
import { TURNING, hairline, turningSpan, type Template } from "../template.ts";

/** How big each rank's body is in an orrery. */
const PLANET: Record<Rank, number> = { hour: 11, minute: 7, second: 4.6 };

/** How far out the last joint may be. */
const REACH = 78;

/**
 * Where the pivot goes and how much the arms are scaled, so that in this pose of
 * the slow two the pivot, every orbit that is drawn and all the second can reach
 * just fit the box. It depends on the hour and the minute alone, so within a
 * track it hardly moves.
 */
export function framing(
  machine: Chain,
  now: Pick<Now, "h" | "m">,
): { pivot: Point; scale: number } {
  if (!machine.framed) return { pivot: [0, 0], scale: 1 };
  const { points } = hang(machine, { ...now, s: 0 }, [0, 0], 1);
  const all = machine.orbits === "dashed" || machine.orbits === "solid";
  const [low, high]: [Point, Point] = [
    [0, 0],
    [0, 0],
  ];
  machine.lengths.forEach((length, i) => {
    const r = all || i === 2 ? length : 0;
    for (const axis of [0, 1] as const) {
      low[axis] = Math.min(low[axis], points[i]![axis] - r);
      high[axis] = Math.max(high[axis], points[i]![axis] + r);
    }
  });
  const scale = (2 * REACH) / Math.max(high[0] - low[0], high[1] - low[1]);
  return {
    pivot: [(-(low[0] + high[0]) / 2) * scale, (-(low[1] + high[1]) / 2) * scale],
    scale,
  };
}

function hang(machine: Chain, now: Pick<Now, "h" | "m" | "s">, pivot: Point, scale: number) {
  const turn: Record<Rank, number> = { hour: now.h, minute: now.m, second: now.s };
  const points: Point[] = [pivot];
  const angles: number[] = [];
  let from = 0;
  machine.order.forEach((rank, i) => {
    const angle = (machine.relative ? from : 0) + turn[rank] * TAU;
    points.push(polar(angle, machine.lengths[i]! * scale, points[i]));
    angles.push(angle);
    from = angle;
  });
  return { points, angles };
}

/** Where each joint is, from the pivot out, and the angle each arm is at. */
export function joints(
  machine: Chain,
  now: Pick<Now, "h" | "m" | "s">,
  framed: Pick<Now, "h" | "m"> = now,
) {
  const { pivot, scale } = framing(machine, framed);
  return { ...hang(machine, now, pivot, scale), scale };
}

export const chain: Template<Chain> = {
  deal(rng) {
    const arms = rng.weighted([
      ["line", 4],
      ["blade", 3],
      ["link", 3],
      ["none", 3],
    ] as const);
    const order = rng.weighted<Chain["order"]>([
      [["hour", "minute", "second"], 5],
      [["minute", "hour", "second"], 2],
    ]);
    // The last arm is the longest: it is the one that is seen to move.
    const shares = [rng.range(0.7, 1.1), rng.range(0.8, 1.15), rng.range(1.35, 1.8)];
    const total = shares.reduce((a, b) => a + b);
    const machine: Chain = {
      kind: "chain",
      order,
      lengths: shares.map((s) => round((s / total) * REACH, 1)) as Chain["lengths"],
      relative: rng.chance(0.6),
      arms,
      joints: arms === "link" ? "ring" : rng.pick(["dot", "ring", "none"] as const),
      orbits:
        arms === "none"
          ? rng.pick(["dashed", "solid"] as const)
          : rng.pick(["dashed", "solid", "last", "none"] as const),
      tail: arms === "none" || rng.chance(0.55) ? 0 : round(rng.range(0.15, 0.3), 2),
      framed: true,
    };
    return { machine, box: [200, 200] };
  },

  traits: (machine) => ({
    machine: machine.arms === "none" ? "orrery" : "chain",
    ...(machine.arms === "none" ? {} : { arms: machine.arms }),
    root: machine.order[0],
    angles: machine.relative ? "relative" : "absolute",
    orbits: machine.orbits,
  }),

  gaits: TURNING,
  menu: {
    2: ["settle", "pulse", "flex"],
    3: ["give", "wake", "ripple", "glow", "recoil"],
    4: ["tension", "flourish", "cascade", "burst", "stumble"],
  },
  span: (_, spec) => turningSpan(spec),

  draw(machine, { spec, palette, stroke, on, back, front }) {
    const { order, lengths } = machine;
    const orrery = machine.arms === "none";
    const link = machine.arms === "link";
    const [give, flex, cascade] = [on("give"), on("flex"), on("cascade")];

    const orbits = lengths.map((r, i) => {
      const drawn = machine.orbits !== "none" && (machine.orbits !== "last" || i === 2);
      const circle = el("circle", {
        r,
        cx: 0,
        cy: 0,
        ...hairline(palette, machine.orbits === "dashed" ? 1.3 : 0.8),
        ...(machine.orbits === "dashed" ? { "stroke-dasharray": "1.3 2.8" } : {}),
      });
      if (drawn) back.append(circle);
      return circle;
    });

    const arms = order.map((rank) => {
      const wide = stroke[rank] * (link ? 2.1 : 1);
      const arm =
        machine.arms === "blade"
          ? el("path", { fill: palette[rank] })
          : el("path", {
              fill: "none",
              stroke: palette[rank],
              "stroke-width": f(wide),
              "stroke-linecap": link ? "round" : spec.stroke.cap,
            });
      // A link is a bar with its middle cut out.
      const slot = el("path", {
        fill: "none",
        stroke: palette.bg,
        "stroke-width": f(Math.max(0.6, wide - 2)),
        "stroke-linecap": "round",
      });
      if (!orrery) front.append(arm);
      if (link) front.append(slot);
      return { rank, arm, slot, wide };
    });

    const size = (rank: Rank) =>
      orrery ? PLANET[rank] : link ? stroke[rank] * 0.55 : 1 + stroke[rank] * 0.62;
    const pins = order.map((rank, i) => {
      const hollow = machine.joints === "ring" && !orrery && !link && i < 2;
      const pin = el("circle", {
        r: f(size(rank)),
        fill: hollow ? palette.bg : palette[rank],
        ...(hollow ? { stroke: palette[rank], "stroke-width": 1 } : {}),
      });
      return { rank, pin, shown: orrery || i === 2 || machine.joints !== "none" };
    });
    const root = el("circle", {
      cx: 0,
      cy: 0,
      r: orrery ? 1.6 : link ? f(stroke[order[0]] * 0.55) : f(1.2 + stroke[order[0]] * 0.5),
      fill: orrery ? palette.line : link ? palette[order[0]] : palette.bg,
      ...(orrery || link ? {} : { stroke: palette[order[0]], "stroke-width": 1.1 }),
    });
    front.append(root, ...pins.filter((p) => p.shown).map((p) => p.pin));

    /**
     * The arms before the last give a little, the other way, and a hair after the
     * beat: on it, they would take back the speed the last one is carrying. That
     * one keeps its own angle on the page, whatever it is hung from.
     */
    const posed = (now: Now) => {
      const back = (give * now.boost * 0.32 * ring(now.sf - 0.05, 1.5, 0.5)) / 60;
      const inner = order[1];
      return joints(
        machine,
        {
          h: now.h - (inner === "hour" ? 0.7 * back : 0.3 * back),
          m: now.m - (inner === "minute" ? 0.7 * back : 0.3 * back),
          s: now.s + (machine.relative ? back : 0),
        },
        now,
      );
    };

    return {
      paint(now) {
        const { points, angles, scale } = posed(now);
        set(root, { cx: f(points[0]![0]), cy: f(points[0]![1]) });
        order.forEach((rank, i) => {
          const [a, b] = [points[i]!, points[i + 1]!];
          set(orbits[i]!, { cx: f(a[0]), cy: f(a[1]), r: f(lengths[i]! * scale) });
          const { arm, slot, wide } = arms[i]!;
          const last = i === 2;
          const start = last
            ? polar(angles[i]! + Math.PI, lengths[i]! * scale * machine.tail, a)
            : a;
          if (machine.arms === "blade") {
            const across = angles[i]! + Math.PI / 2;
            const [base, tip] = [wide * 0.85, wide * 0.22];
            set(arm, {
              d: through(
                [
                  polar(across, base * 0.6, start),
                  polar(across, base, a),
                  polar(across, tip, b),
                  polar(across, -tip, b),
                  polar(across, -base, a),
                  polar(across, -base * 0.6, start),
                ],
                true,
              ),
            });
          } else if (!orrery) {
            // The last arm bows as it stops: its tip is there, its middle is not.
            const bow = last ? flex * now.boost * 3.2 * ring(now.sf, 2, 0.6) : 0;
            const middle = polar(angles[i]! + Math.PI / 2, bow, [
              (start[0] + b[0]) / 2,
              (start[1] + b[1]) / 2,
            ]);
            const d = `M${f(start[0])} ${f(start[1])}Q${f(middle[0])} ${f(middle[1])} ${f(b[0])} ${f(b[1])}`;
            set(arm, { d });
            if (link) set(slot, { d });
          }
          // At the turn of the minute a swell runs out along the joints.
          const swell = cascade * 0.6 * bump(now.turned - i * 0.14, 0.1, 0.4);
          set(pins[i]!.pin, {
            cx: f(b[0]),
            cy: f(b[1]),
            r: f(size(rank) * (1 + swell + (last ? 0.4 * now.pulse : 0))),
          });
        });
      },
      body(now) {
        const { points, angles } = posed(now);
        const across = angles[2]! + Math.PI / 2;
        return { at: points[3]!, r: size(order[2]), push: polar(across, -1) };
      },
    };
  },
};
