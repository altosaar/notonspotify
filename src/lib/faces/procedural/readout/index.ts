/**
 * PLACEHOLDER — one readout, so that the contract runs end to end before the
 * system is written. Three concentric arcs, which is eclipse.svelte with its
 * numbers taken out of a hat. Replace all of it; keep the default export.
 *
 * What it is here to show:
 *   - generate() draws every choice from a named fork of the seed, rounds its
 *     floats, and returns nothing that JSON would change
 *   - build() makes its DOM once in mount() and only sets attributes after
 *   - update() is a function of its input: the gait, the overshoot and the
 *     pulse are all read off `sf`, and all three are at rest when it is 0
 *   - juice is a ladder: each effect names the rung it comes in at
 */
import type { Face, FaceInput } from "../../kit.ts";
import { ADVANCE, TAU, bump, ring } from "../motion.ts";
import { el, set, stage } from "../mount.ts";
import { phases } from "../phases.ts";
import { rng, round } from "../seed.ts";
import { RANKS, pickPalette, type Palette } from "../skin.ts";
import type { Juice, Spec, System } from "../types.ts";

export interface ReadoutSpec extends Spec {
  palette: Palette;
  /** In a box 200 across: the outermost ring's radius, and the step inward. */
  outer: number;
  step: number;
  width: number;
  /** Which rank has the outermost ring. */
  order: "hour-out" | "second-out";
  cap: "round" | "butt";
  gait: "sweep" | "tick";
}

function generate(seed: string): ReadoutSpec {
  const root = rng(seed);
  const shape = root.fork("shape");
  const palette = pickPalette(root.fork("palette"));
  const width = round(shape.range(4, 11), 1);
  const order = shape.chance(0.6) ? "hour-out" : "second-out";
  const cap = shape.chance(0.7) ? "round" : "butt";
  const gait = root.fork("motion").chance(0.5) ? "sweep" : "tick";
  const juice = root.fork("juice").weighted<Juice>([
    [0, 1],
    [1, 3],
    [2, 3],
    [3, 2],
    [4, 1],
  ]);
  return {
    system: "readout",
    version: 0,
    seed,
    juice,
    traits: { layout: "concentric", mark: "arc", order, cap, gait, palette: palette.name },
    palette,
    outer: 88,
    step: round(width + shape.range(4, 10), 1),
    width,
    order,
    cap,
    gait,
  };
}

function build(spec: ReadoutSpec): Face {
  const { palette, juice } = spec;
  return {
    name: `readout-${spec.seed}`,
    mount(host, initial) {
      const { root, svg, remove } = stage(host, {
        viewBox: [0, 0, 200, 200],
        background: palette.bg,
      });

      const ranks = spec.order === "hour-out" ? RANKS : [...RANKS].reverse();
      const arcs = ranks.map((rank, i) => {
        const r = spec.outer - i * spec.step;
        const circle = { cx: 100, cy: 100, r, fill: "none", "stroke-width": spec.width };
        const arc = el("circle", {
          ...circle,
          stroke: palette[rank],
          "stroke-linecap": spec.cap,
          // A length of 1 all the way round, so a fraction is a dash length.
          pathLength: 1,
          transform: "rotate(-90 100 100)",
        });
        svg.append(el("circle", { ...circle, stroke: palette.line }), arc);
        return { rank, r, arc };
      });
      const lane = arcs.find((a) => a.rank === "second")!;
      const head = el("circle", { fill: palette.second });
      svg.append(head);

      const update = (input: FaceInput) => {
        const p = phases(input);

        // The second's gait. Rung 0 is exact and nothing else: a ticking second
        // is simply there. Rung 1 gives the tick a shape; rung 2 lets it carry
        // past the mark and settle.
        let advance = spec.gait === "sweep" ? ADVANCE.sweep(p.sf) : ADVANCE.step(p.sf);
        if (spec.gait === "tick" && juice >= 1) advance = ADVANCE.tick(p.sf);
        if (spec.gait === "tick" && juice >= 2) advance += 0.3 * ring(p.sf, 2, 0.5);
        const turn = { hour: p.h, minute: p.m, second: ((p.second % 60) + advance) / 60 };

        for (const { rank, arc } of arcs) {
          set(arc, { "stroke-dasharray": `${Math.max(0, turn[rank]).toFixed(5)} 1` });
        }

        // Rung 2: the head of the second's arc swells on the beat and lets go.
        const pulse = juice >= 2 ? bump(p.sf, 0.05, 0.35) : 0;
        const angle = turn.second * TAU;
        set(head, {
          cx: (100 + Math.sin(angle) * lane.r).toFixed(3),
          cy: (100 - Math.cos(angle) * lane.r).toFixed(3),
          r: (spec.width * (0.5 + 0.45 * pulse)).toFixed(3),
        });
      };

      update(initial);
      return { root, update, destroy: remove };
    },
  };
}

const readout: System<ReadoutSpec> = {
  id: "readout",
  label: "Readouts",
  about: "A mark riding a path, at three ranks.",
  generate,
  build,
};

export default readout;
