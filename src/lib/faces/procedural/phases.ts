/**
 * The time a procedural face is told, in the terms it draws with.
 *
 * The same seam the mirrors have in ../clocksdev/time.ts, and the same meaning:
 *
 *   second, minute   the TRACK, running. Zero when it starts.
 *   hour             the PLAYLIST. Where this track is in the list, as a
 *                    fraction of twelve. It holds still for the whole track.
 *
 * So within one track only two of the three move, and the minute moves six
 * degrees a minute — at a glance, not at all. What makes a face look alive at
 * the pace a track runs at is the second, and under that the tick itself:
 * `sf`, which runs 0 to 1 once a second. A pendulum's swing, a bounce and
 * every effect that answers the tick are functions of `sf`.
 *
 * Everything here is a plain function of the input, which is the whole rule a
 * face has to keep (see ./motion.ts): the same input must draw the same frame.
 */
import type { FaceInput } from "../kit.ts";

export interface Phases {
  /** Seconds into the track, as given, never negative. */
  elapsed: number;

  /** Whole seconds since the track began. */
  second: number;
  /** How far through the current second: 0 ≤ sf < 1. The tick's own clock. */
  sf: number;
  /** Whole minutes since the track began. */
  minute: number;
  /** How far through the current minute: 0 ≤ mf < 1. */
  mf: number;

  /** The three hands, each as a turn of its own dial, 0 ≤ x < 1, continuous. */
  /** Playlist position. Fixed while the track plays. */
  h: number;
  /** One turn an hour. */
  m: number;
  /** One turn a minute. The same number as `mf`. */
  s: number;
}

const frac = (n: number) => n - Math.floor(n);

export function phases({ elapsed, hours }: FaceInput): Phases {
  const t = Math.max(0, elapsed);
  return {
    elapsed: t,
    second: Math.floor(t),
    sf: frac(t),
    minute: Math.floor(t / 60),
    mf: frac(t / 60),
    h: frac(hours / 12),
    m: frac(t / 3600),
    s: frac(t / 60),
  };
}
