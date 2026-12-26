/**
 * Mechanisms: a small machine that time drives.
 *
 * There is no scale to read. There are bodies, and the time is the pose they are
 * in. ./README.md says what there is; the way through the code is
 *
 *   ./spec.ts      what a mechanism is, written down
 *   ./generate.ts  seed → spec
 *   ./drivers.ts   phase → pose
 *   ./now.ts       time → where each rank has got to, gait and effects in it
 *   ./machines     one file each: how it is dealt and how it is drawn
 *   ./effects.ts   what any of them can have around the second's body
 */
import type { Face, FaceInput } from "../../kit.ts";
import { el, stage } from "../mount.ts";
import { ranked } from "../skin.ts";
import type { System } from "../types.ts";
import { effects } from "./effects.ts";
import { generate } from "./generate.ts";
import { amount, teller } from "./now.ts";
import { MARGIN, type MechanismSpec } from "./spec.ts";
import { templateOf } from "./templates.ts";

export { PRESETS } from "./presets.ts";
export type { MechanismSpec } from "./spec.ts";

export function build(spec: MechanismSpec): Face {
  return {
    name: `mechanism-${spec.seed}`,
    mount(host, initial) {
      const [w, h] = spec.box;
      const { root, svg, id, remove } = stage(host, {
        viewBox: [-w / 2, -h / 2, w, h],
        background: spec.palette.bg,
      });
      const [back, under, front, over] = [el("g"), el("g"), el("g"), el("g")];
      const all = el("g", {}, back, under, front, over);
      svg.append(all);

      const template = templateOf(spec.machine.kind);
      const tell = teller(spec);
      const machine = template.draw(spec.machine, {
        spec,
        palette: spec.palette,
        stroke: ranked(spec.stroke.base, spec.stroke.ratio),
        on: (kind) => amount(spec, kind),
        id,
        back,
        front,
        half: [w / 2 - MARGIN, h / 2 - MARGIN],
      });
      const answer = effects(spec, all, under, over, template.span(spec.machine, spec));

      const update = ({ elapsed, hours }: FaceInput) => {
        const now = tell(elapsed, hours);
        machine.paint(now);
        answer(
          now,
          machine.body(now),
          (seconds) => machine.body(tell(Math.max(0, elapsed - seconds), hours)).at,
        );
      };
      update(initial);
      return { root, update, destroy: remove };
    },
  };
}

const mechanism: System<MechanismSpec> = {
  id: "mechanism",
  label: "Mechanisms",
  about: "A small machine that time drives: the time is the pose its bodies are in.",
  generate,
  build,
};

export default mechanism;
