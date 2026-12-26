/**
 * Outpainting: filling the room around a face with more of the same picture.
 *
 * The word is borrowed from images, and so is the rule. The original, the
 * "seed", stays exactly where and what it was, and everything around it is a
 * plausible continuation of what it shows: a series of rings goes on outward, a
 * grid goes on at its pitch, a shadow cut off by the edge gets its other half.
 * The faces are vectors, so the continuation is drawn, not painted.
 */
import type { ClockTime } from "../clocksdev/time.ts";
import type { Face, FaceInput } from "../kit.ts";
import type { Frame } from "./frame.ts";

/** The part of a mirror's manifest entry a continuation can need. */
export interface Entry {
  slug: string;
  background: string | null;
  color: string | null;
  aspectRatio: string | null;
}

export interface Context {
  /** `.mirror`: the whole region between the tabs and the strip. */
  stage: HTMLElement;
  /** `.mirror-box`: the face, mounted, at its own size. */
  seed: HTMLElement;
  /** For the methods that need more than one of it. Mounts through the same
   *  door as the seed, so whatever was stripped off that is stripped off these. */
  face: Face;
  entry: Entry | undefined;
  initial: FaceInput;
  /** Measured afresh on each call. Null while there is nothing to measure. */
  frame(): Frame | null;
}

export interface Painted {
  /** The same input the seed was just handed, already speeded up if it is. */
  update(input: FaceInput, time: ClockTime): void;
  /** The stage or the seed changed size. Always followed by an update. */
  resize(): void;
  destroy(): void;
}

export interface Outpainter {
  /** `flat`, or `tria:lines` for one that only makes sense on one face. */
  id: string;
  /** A few words, for the picker. */
  label: string;
  mount(ctx: Context): Painted;
}
