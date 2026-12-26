/**
 * Readouts: a mark riding a path, at three ranks.
 *
 * Seven of the kept mirrors are that and nothing else, and differ only in the
 * path, how three of them are laid out, the mark, and what is drawn between the
 * three. Those four are the choices here. Read ./spec.ts for what a face is made
 * of, ./table.ts for what goes with what, ./pose.ts for how it moves.
 */
import type { System } from "../types.ts";
import { mountReadout } from "./draw.ts";
import { generate } from "./generate.ts";
import type { ReadoutSpec } from "./spec.ts";

export { PRESETS } from "./presets.ts";
export type { ReadoutSpec } from "./spec.ts";

const readout: System<ReadoutSpec> = {
  id: "readout",
  label: "Readouts",
  about: "A mark riding a path, at three ranks.",
  generate,
  build: (spec) => ({
    name: `readout-${spec.seed}`,
    mount: (host, initial) => mountReadout(spec, host, initial),
  }),
};

export default readout;
