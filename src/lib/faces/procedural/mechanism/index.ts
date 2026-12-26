/**
 * PLACEHOLDER — one mechanism, so that the contract runs end to end before the
 * system is written. Three arms, each pivoting on the end of the last, which is
 * precession.svelte with its numbers taken out of a hat. Replace all of it;
 * keep the default export.
 *
 * What it is here to show:
 *   - generate() draws every choice from a named fork of the seed, rounds its
 *     floats, and returns nothing that JSON would change
 *   - build() makes its DOM once in mount() and only sets attributes after
 *   - update() is a function of its input: the gait and the settle are read off
 *     `sf`, and both are at rest when it is 0
 *   - juice is a ladder: each effect names the rung it comes in at
 */
import type { Face, FaceInput } from "../../kit.ts";
import { ADVANCE, TAU, bump, ring } from "../motion.ts";
import { el, set, stage } from "../mount.ts";
import { phases } from "../phases.ts";
import { rng, round } from "../seed.ts";
import { RANKS, pickPalette, ranked, type Palette } from "../skin.ts";
import type { Juice, Spec, System } from "../types.ts";

export interface MechanismSpec extends Spec {
  palette: Palette;
  /** Hour, minute, second, in a box 200 across with the pivot at its centre. */
  lengths: [number, number, number];
  /** The hour arm's stroke, and how much thinner each arm after it is. */
  weight: number;
  ratio: number;
  /** Each arm turns from where the last one points, or each from twelve. */
  relative: boolean;
  /** Draw the circle each joint travels. */
  orbits: boolean;
  gait: "sweep" | "tick";
}

function generate(seed: string): MechanismSpec {
  const root = rng(seed);
  const shape = root.fork("shape");
  const palette = pickPalette(root.fork("palette"));
  // Three shares of a reach that keeps the whole chain inside the box.
  const shares = [shape.range(0.6, 1.4), shape.range(0.7, 1.5), shape.range(0.8, 1.8)];
  const total = shares[0]! + shares[1]! + shares[2]!;
  const lengths = shares.map((share) => round((share / total) * 88, 1)) as [number, number, number];
  const relative = shape.chance(0.6);
  const orbits = shape.chance(0.7);
  const gait = root.fork("motion").chance(0.5) ? "sweep" : "tick";
  const juice = root.fork("juice").weighted<Juice>([
    [0, 1],
    [1, 3],
    [2, 3],
    [3, 2],
    [4, 1],
  ]);
  return {
    system: "mechanism",
    version: 0,
    seed,
    juice,
    traits: {
      machine: "chain",
      angles: relative ? "relative" : "absolute",
      orbits: orbits ? "drawn" : "hidden",
      gait,
      palette: palette.name,
    },
    palette,
    lengths,
    weight: round(shape.range(2.4, 4.2), 1),
    ratio: round(shape.range(1.4, 1.8), 2),
    relative,
    orbits,
    gait,
  };
}

function build(spec: MechanismSpec): Face {
  const { palette, juice } = spec;
  return {
    name: `mechanism-${spec.seed}`,
    mount(host, initial) {
      const { root, svg, remove } = stage(host, {
        viewBox: [-100, -100, 200, 200],
        background: palette.bg,
      });

      const stroke = ranked(spec.weight, spec.ratio);
      const parts = RANKS.map((rank, i) => {
        const orbit = el("circle", {
          r: spec.lengths[i]!,
          fill: "none",
          stroke: palette.line,
          "stroke-width": 0.6,
          "stroke-dasharray": "1 2.6",
          display: spec.orbits ? "inline" : "none",
        });
        const arm = el("line", {
          stroke: palette[rank],
          "stroke-width": stroke[rank],
          "stroke-linecap": "round",
        });
        return { rank, length: spec.lengths[i]!, orbit, arm };
      });
      const joints = RANKS.map((rank) =>
        el("circle", { fill: palette.bg, stroke: palette[rank], "stroke-width": 0.8 }),
      );
      svg.append(...parts.map((p) => p.orbit), ...parts.map((p) => p.arm), ...joints);
      svg.append(
        el("circle", { r: 1.8, fill: palette.bg, stroke: palette.hour, "stroke-width": 0.9 }),
      );

      const update = (input: FaceInput) => {
        const p = phases(input);

        // Rung 0: a ticking second is simply there. Rung 1: the tick has a
        // shape. Rung 2: the arm carries past the mark and settles.
        let advance = spec.gait === "sweep" ? ADVANCE.sweep(p.sf) : ADVANCE.step(p.sf);
        if (spec.gait === "tick" && juice >= 1) advance = ADVANCE.tick(p.sf);
        if (spec.gait === "tick" && juice >= 2) advance += 0.35 * ring(p.sf, 2, 0.5);
        const turn = { hour: p.h, minute: p.m, second: ((p.second % 60) + advance) / 60 };

        let x = 0;
        let y = 0;
        let from = 0;
        parts.forEach(({ rank, length, orbit, arm }, i) => {
          const angle = (spec.relative ? from : 0) + turn[rank] * TAU;
          const x2 = x + Math.sin(angle) * length;
          const y2 = y - Math.cos(angle) * length;
          set(orbit, { cx: x.toFixed(3), cy: y.toFixed(3) });
          set(arm, { x1: x.toFixed(3), y1: y.toFixed(3), x2: x2.toFixed(3), y2: y2.toFixed(3) });
          // Rung 2: the last joint swells on the beat and lets go.
          const pulse = rank === "second" && juice >= 2 ? bump(p.sf, 0.05, 0.35) : 0;
          set(joints[i]!, {
            cx: x2.toFixed(3),
            cy: y2.toFixed(3),
            r: (1.2 + stroke[rank] * 0.35 + 1.4 * pulse).toFixed(3),
          });
          x = x2;
          y = y2;
          from = angle;
        });
      };

      update(initial);
      return { root, update, destroy: remove };
    },
  };
}

const mechanism: System<MechanismSpec> = {
  id: "mechanism",
  label: "Mechanisms",
  about: "A small machine that time drives.",
  generate,
  build,
};

export default mechanism;
