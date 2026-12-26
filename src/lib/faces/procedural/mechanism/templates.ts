/** The machines there are. Adding one is a file in ./machines and a line here. */
import { bouncers } from "./machines/bouncers.ts";
import { camera } from "./machines/camera.ts";
import { chain } from "./machines/chain.ts";
import { crank } from "./machines/crank.ts";
import { lamp } from "./machines/lamp.ts";
import { pendulum } from "./machines/pendulum.ts";
import { recorder } from "./machines/recorder.ts";
import { rollers } from "./machines/rollers.ts";
import type { Machine } from "./spec.ts";
import type { Template } from "./template.ts";

export const TEMPLATES = {
  chain,
  rollers,
  pendulum,
  bouncers,
  lamp,
  camera,
  recorder,
  crank,
} satisfies { [K in Machine["kind"]]: Template<Extract<Machine, { kind: K }>> };

/** The template for a kind, which is the one its machines are safe to hand to. */
export const templateOf = (kind: Machine["kind"]) =>
  TEMPLATES[kind] as unknown as Template<Machine>;
