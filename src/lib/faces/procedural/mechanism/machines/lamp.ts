/**
 * Posts and a light: shadow. The second is the lamp, and goes round; the hour
 * and the minute stand still enough, and throw their shadows away from it.
 *
 * The shadows are flat shapes and not blurs. A soft one is a wide faint shape
 * under a narrow dark one, which costs nothing.
 */
import { TAU, bump, ring } from "../../motion.ts";
import { el, set } from "../../mount.ts";
import { round } from "../../seed.ts";
import { f, polar, through, type Point } from "../drivers.ts";
import type { Now } from "../now.ts";
import type { Lamp } from "../spec.ts";
import { TURNING, hairline, turningSpan, type Template } from "../template.ts";

const PLATE = 86;

/**
 * What a round post keeps the light off: from its two sides, away from the lamp,
 * wider as it goes. `spread` over 1 is the half-shadow, under 1 the core.
 */
export function shade(lamp: Point, post: Point, r: number, long: number, spread: number): Point[] {
  const [dx, dy] = [post[0] - lamp[0], post[1] - lamp[1]];
  const d = Math.max(Math.hypot(dx, dy), r + 0.5);
  const [ux, uy] = [dx / d, dy / d];
  const near = r;
  const far = r * (1 + (long / d) * spread);
  const end: Point = [post[0] + ux * long, post[1] + uy * long];
  return [
    [post[0] - uy * near, post[1] + ux * near],
    [end[0] - uy * far, end[1] + ux * far],
    [end[0] + uy * far, end[1] - ux * far],
    [post[0] + uy * near, post[1] - ux * near],
  ];
}

const cast = (lamp: Point, p: Point, scale: number): Point => [
  lamp[0] + (p[0] - lamp[0]) * scale,
  lamp[1] + (p[1] - lamp[1]) * scale,
];

export const lamp: Template<Lamp> = {
  deal(rng) {
    const posts = rng.pick(["hands", "pegs"] as const);
    const inner = posts === "pegs" && rng.chance(0.45);
    const machine: Lamp = {
      kind: "lamp",
      posts,
      orbit: round(inner ? rng.range(13, 18) : rng.range(70, 76), 1),
      reach:
        posts === "hands"
          ? [round(rng.range(36, 44), 1), round(rng.range(56, 62), 1)]
          : inner
            ? [round(rng.range(36, 40), 1), round(rng.range(58, 63), 1)]
            : [round(rng.range(18, 25), 1), round(rng.range(41, 46), 1)],
      field: posts === "pegs" ? rng.pick([0, 6, 12, 12] as const) : rng.pick([0, 0, 12] as const),
      plate: "disc",
      shadow: posts === "hands" ? round(rng.range(1.25, 1.5), 2) : round(rng.range(110, 200), 0),
      soft: rng.chance(0.7),
      arm: !inner && rng.chance(0.4),
    };
    return { machine, box: [200, 200] };
  },

  traits: (machine) => ({
    machine: "lamp",
    posts: machine.posts,
    lamp: machine.orbit < 40 ? "inside" : "outside",
    field: String(machine.field),
    shadow: machine.soft ? "soft" : "hard",
  }),

  gaits: TURNING,
  menu: {
    2: ["settle", "pulse", "give"],
    3: ["glow", "ripple", "recoil", "give", "wake"],
    4: ["tension", "flourish", "cascade", "burst", "stumble"],
  },
  span: (_, spec) => turningSpan(spec),

  draw(machine, { spec, palette, stroke, on, id, back, front }) {
    const { orbit, reach, posts } = machine;
    const [give, cascade, glow] = [on("give"), on("cascade"), on("glow")];
    const full = machine.plate === "full";
    const [w, h] = spec.box;
    const inside = orbit < 40;

    const shape = (attributes: Record<string, string | number>) =>
      full
        ? el("rect", { x: -w / 2, y: -h / 2, width: w, height: h, ...attributes })
        : el("circle", { cx: 0, cy: 0, r: PLATE, ...attributes });

    const pool = el("radialGradient", {
      id: id("pool"),
      gradientUnits: "userSpaceOnUse",
      cx: 0,
      cy: 0,
      r: inside ? 92 : 120,
    });
    // It has a middle, a skirt and an edge nobody can find.
    const stops = [
      [0, palette.dark ? 0.42 : 0.3],
      [0.18, palette.dark ? 0.2 : 0.14],
      [0.5, palette.dark ? 0.07 : 0.05],
      [1, 0],
    ] as const;
    pool.append(
      ...stops.map(([offset, opacity]) =>
        el("stop", { offset, "stop-color": palette.second, "stop-opacity": opacity }),
      ),
    );
    const clip = el("clipPath", { id: id("plate") }, shape({}));
    back.append(el("defs", {}, pool, clip));
    back.append(shape({ fill: palette.surface }));
    const light = shape({ fill: `url(#${id("pool")})` });
    back.append(light);

    const dark = palette.dark ? palette.bg : "#101010";
    const under = el("g", { "clip-path": `url(#${id("plate")})` });
    back.append(under);

    // One look for a shadow, whatever casts it: a wide one and a dark one.
    const layers = machine.soft
      ? [
          { opacity: palette.dark ? 0.45 : 0.2, spread: 1.7 },
          { opacity: palette.dark ? 0.75 : 0.32, spread: 0.55 },
        ]
      : [{ opacity: palette.dark ? 0.8 : 0.36, spread: 1 }];

    const pegs: { r: number; rank: "hour" | "minute" | null; i: number }[] = [];
    if (posts === "pegs") {
      pegs.push({ r: 2 + stroke.hour * 1.5, rank: "hour", i: 0 });
      pegs.push({ r: 1.5 + stroke.minute * 1.5, rank: "minute", i: 1 });
    }
    const ringAt = posts === "hands" ? 66 : inside ? 77 : 60;
    for (let i = 0; i < machine.field; i++) pegs.push({ r: 1.7, rank: null, i });
    const standing = pegs.map((peg) => {
      const shadows = layers.map(({ opacity }) => el("path", { fill: dark, opacity }));
      const post = el("circle", { r: f(peg.r), fill: peg.rank ? palette[peg.rank] : palette.line });
      return { ...peg, shadows, post };
    });
    const hands = (posts === "hands" ? (["hour", "minute"] as const) : []).map((rank) => {
      const line = (width: number) =>
        el("line", { "stroke-linecap": spec.stroke.cap, "stroke-width": f(width) });
      const wide = stroke[rank] * 1.15;
      const shadows = layers.map(({ opacity, spread }) => {
        const shadow = line(wide * (spread > 1 ? 2.1 : 1.3));
        set(shadow, { stroke: dark, opacity });
        return shadow;
      });
      const hand = line(wide);
      set(hand, { stroke: palette[rank] });
      return { rank, shadows, hand };
    });
    // Every soft one goes under every dark one.
    layers.forEach((_, i) =>
      under.append(...standing.map((p) => p.shadows[i]!), ...hands.map((p) => p.shadows[i]!)),
    );

    const track = el("circle", { cx: 0, cy: 0, r: orbit, ...hairline(palette, 0.6) });
    back.append(track);
    const arm = el("line", {
      stroke: palette.second,
      "stroke-width": f(Math.max(0.8, stroke.second * 0.5)),
      "stroke-linecap": "round",
    });
    if (machine.arm) front.append(arm);
    front.append(...hands.map((p) => p.hand), ...standing.map((p) => p.post));
    const bulb = el("circle", { fill: palette.second });
    front.append(bulb);
    const size = 2.4 + stroke.second * 0.7;

    const at = (now: Now) => polar(now.s * TAU, orbit);

    return {
      paint(now) {
        const source = at(now);
        set(pool, {
          cx: f(source[0]),
          cy: f(source[1]),
          r: f((inside ? 92 : 120) * (1 + 0.12 * glow * now.breath)),
        });
        set(bulb, { cx: f(source[0]), cy: f(source[1]), r: f(size * (1 + 0.3 * now.pulse)) });
        if (machine.arm) {
          const tail = polar(now.s * TAU + Math.PI, 9);
          set(arm, { x1: f(tail[0]), y1: f(tail[1]), x2: f(source[0]), y2: f(source[1]) });
        }
        // The light swings on its hook, so what it throws runs out and back.
        const sway = give * now.boost * 0.13 * ring(now.sf, 2, 0.65);
        for (const { r, rank, i, shadows, post } of standing) {
          const p = rank
            ? polar((rank === "hour" ? now.h : now.m) * TAU, reach[i as 0 | 1])
            : polar(((i + 0.5) / machine.field) * TAU, ringAt);
          const swell = rank
            ? cascade * 0.3 * bump(now.turned - 0.12 * i, 0.1, 0.4)
            : cascade * 0.9 * bump(now.turned - (0.45 * i) / machine.field, 0.08, 0.35);
          set(post, { cx: f(p[0]), cy: f(p[1]), r: f(r * (1 + swell)) });
          const long = machine.shadow * (1 + sway);
          const fan = rank ? 1 : 0.5;
          layers.forEach(({ spread }, k) =>
            set(shadows[k]!, { d: through(shade(source, p, r, long, spread * fan), true) }),
          );
        }
        for (const { rank, shadows, hand } of hands) {
          const angle = (rank === "hour" ? now.h : now.m) * TAU;
          const a = polar(angle + Math.PI, 6);
          const b = polar(angle, reach[rank === "hour" ? 0 : 1]);
          set(hand, { x1: f(a[0]), y1: f(a[1]), x2: f(b[0]), y2: f(b[1]) });
          const scale = machine.shadow + sway * 0.6;
          const [c, d] = [cast(source, a, scale), cast(source, b, scale)];
          for (const shadow of shadows)
            set(shadow, { x1: f(c[0]), y1: f(c[1]), x2: f(d[0]), y2: f(d[1]) });
        }
      },
      body: (now) => ({ at: at(now), r: size, push: polar(now.s * TAU, 1) }),
    };
  },
};
