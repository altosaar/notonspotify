/**
 * The effects any machine can have, because all they need to know is where the
 * second's body is: a wake behind it, a ring and a light around it, sparks, and
 * the whole machine taking the knock.
 *
 * They all read 0 on the beat, and are hidden (opacity 0) when they do.
 */
import { TAU, bump, easeOut, ring } from "../motion.ts";
import { el, set } from "../mount.ts";
import { f, through, type Point } from "./drivers.ts";
import { amount, type Now } from "./now.ts";
import type { MechanismSpec } from "./spec.ts";

/** The second's body, for whatever answers it. */
export interface Body {
  at: Point;
  r: number;
  /** Which way it hits, as a unit vector: the machine recoils along it. */
  push: Point;
}

const SAMPLES = 24;
const SPARKS = 9;

export function effects(
  spec: MechanismSpec,
  machine: SVGGElement,
  under: SVGGElement,
  over: SVGGElement,
  /** How far back a wake goes, in seconds. */
  span: number,
) {
  const on = {
    wake: amount(spec, "wake"),
    ripple: amount(spec, "ripple"),
    glow: amount(spec, "glow"),
    burst: amount(spec, "burst"),
    recoil: amount(spec, "recoil"),
  };
  const lapping = amount(spec, "flourish") > 0;
  const ink = spec.palette.second;

  const wake = el("path", { fill: ink, opacity: 0 });
  const ripple = el("circle", { fill: "none", stroke: ink, opacity: 0 });
  const halo = [el("circle", { fill: ink, opacity: 0 }), el("circle", { fill: ink, opacity: 0 })];
  const sparks = Array.from({ length: SPARKS }, () => el("circle", { fill: ink, opacity: 0 }));
  if (on.glow) under.append(...halo);
  if (on.wake) under.append(wake);
  if (on.ripple) under.append(ripple);
  if (on.burst) over.append(...sparks);

  return (now: Now, body: Body, before: (seconds: number) => Point) => {
    const [x, y] = body.at;

    if (on.wake) {
      // As long as the breath is deep, so it draws in to the body for the beat. A
      // tick is over in a moment and has its breath in that, unless this is the
      // extra lap at the minute's turn, which takes the whole second.
      const ticking = spec.gait === "tick" && !(lapping && now.turned > 0);
      const into = Math.max(0, (now.sf - 1 + spec.lead) / spec.lead);
      const breath = ticking ? Math.sin(Math.PI * into) : now.breath;
      const reach = (ticking ? spec.lead : span * Math.min(1.4, now.boost)) * on.wake * breath;
      if (reach > 0.001) {
        const spine = Array.from({ length: SAMPLES }, (_, i) =>
          before((reach * i) / (SAMPLES - 1)),
        );
        // No wider than it is long: a big disc that has hardly moved has no wake.
        const [tx, ty] = spine[SAMPLES - 1]!;
        const wide = Math.min(body.r * 0.85, Math.hypot(tx - x, ty - y) * 0.6);
        set(wake, { d: taper(spine, wide), opacity: f(0.34 * breath) });
      } else set(wake, { d: "M0 0", opacity: 0 });
    }

    if (on.ripple) {
      const u = Math.min(1, now.sf / 0.75);
      set(ripple, {
        cx: f(x),
        cy: f(y),
        r: f(body.r + 9 * easeOut(u)),
        "stroke-width": f(1.4 * (1 - u) + 0.2),
        opacity: f(Math.min(0.85, 0.5 * on.ripple * now.boost) * bump(now.sf, 0.08, 0.67)),
      });
    }

    if (on.glow) {
      const light = Math.min(0.24, 0.13 * on.glow * now.boost);
      halo.forEach((circle, i) =>
        set(circle, {
          cx: f(x),
          cy: f(y),
          r: f(body.r + (i + 1) * 3.6 * (0.5 + 0.5 * now.breath)),
          opacity: f(light * now.breath),
        }),
      );
    }

    if (on.burst) {
      const u = now.turned / 0.8;
      sparks.forEach((spark, i) => {
        const angle = (i / SPARKS) * TAU + 0.35;
        const out = body.r + 10 * easeOut(u);
        set(spark, {
          cx: f(x + Math.sin(angle) * out),
          cy: f(y - Math.cos(angle) * out),
          r: f(1.3 * (1 - Math.min(1, u)) + 0.1),
          opacity: f(0.9 * bump(now.turned, 0.08, 0.72)),
        });
      });
    }

    if (on.recoil) {
      const by = 0.9 * on.recoil * Math.min(1.8, now.boost) * ring(now.sf, 1.5, 0.45);
      const [px, py] = body.push;
      set(machine, { transform: `translate(${f(px * by)} ${f(py * by)})` });
    } else set(machine, { transform: "translate(0 0)" });
  };
}

/** A stroke along a spine that is `r` wide each side at its head and nothing at
 *  its tail. */
function taper(spine: Point[], r: number): string {
  const left: Point[] = [];
  const right: Point[] = [];
  spine.forEach(([x, y], i) => {
    const [ax, ay] = spine[Math.max(0, i - 1)]!;
    const [bx, by] = spine[Math.min(spine.length - 1, i + 1)]!;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const wide = (r * (1 - i / (spine.length - 1))) / length;
    left.push([x - (by - ay) * wide, y + (bx - ax) * wide]);
    right.push([x + (by - ay) * wide, y - (bx - ax) * wide]);
  });
  return through([...left, ...right.reverse()], true);
}
