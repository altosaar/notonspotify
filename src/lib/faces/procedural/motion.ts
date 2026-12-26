/**
 * Motion with no memory.
 *
 * The one rule a procedural face keeps: `update(input)` draws a frame that
 * depends on the input and nothing else. No timers, no requestAnimationFrame of
 * its own, no CSS transitions or animations, nothing remembered from the frame
 * before. Three things on this site depend on it:
 *
 *   - the clock stops painting the moment a track is paused, and whatever is on
 *     screen then stays there: it has to be a true frame, not one caught
 *     halfway through an animation that will never finish
 *   - a seek, the 10× flag and the gallery's scrubber all hand a face times out
 *     of order
 *   - reduced motion hands it whole seconds only (see ../../clock.ts), and gets
 *     a still, exact face for free — provided the next rule holds too
 *
 * The next rule: AT A WHOLE SECOND THE FACE IS AT REST. Every effect below is 0
 * when its clock reads 0, so a frame drawn at `sf = 0` shows the plain reading
 * with nothing in flight. An effect that starts at full and decays (a flash
 * that is brightest on the tick itself) would leave a reduced-motion face lit
 * for good; give it an attack instead, however short.
 *
 * And so on a whole second every rung of the ladder draws the same frame,
 * which ./procedural.test.ts holds each face to. Juice is what happens between
 * the beats; none of it is left standing on one. A glow breathes with the
 * second, it does not burn.
 *
 * The turn of the minute is where the two rules bite. At 60.0 the second reads
 * nought, on every rung, so whatever has to get back to the start has to be
 * there by then: a trail that drains or a ball that flies home does it in the
 * last part of the fifty-ninth second and lands on the turn. Only what begins
 * from nothing can come after it: the extra lap, the burst, the ripple.
 *
 * So a spring is not simulated here, it is evaluated: the settle after a tick
 * is a function of how long ago the tick was. Particles, cascades and ripples
 * go the same way — where each one is depends only on its own number and the
 * time since the event that set it off.
 */

export const TAU = Math.PI * 2;

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 below `from`, 1 above `to`, eased between. */
export function smooth(x: number, from = 0, to = 1): number {
  const u = clamp((x - from) / (to - from));
  return u * u * (3 - 2 * u);
}

export const easeIn = (x: number) => clamp(x) ** 3;
export const easeOut = (x: number) => 1 - (1 - clamp(x)) ** 3;
export const easeInOut = (x: number) => {
  const u = clamp(x);
  return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
};
/** Past the mark and back: the easing cells.svelte moves its dots with. */
export const backOut = (x: number, overshoot = 1.7) => {
  const u = clamp(x) - 1;
  return 1 + (overshoot + 1) * u * u * u + overshoot * u * u;
};

/**
 * An envelope for anything that answers an event: 0 at 0, up to 1 by `attack`,
 * gone by `attack + release`. `x` is time since the event, in whatever unit
 * the two spans are in — usually `sf`, so a whole second.
 */
export function bump(x: number, attack = 0.06, release = 0.4): number {
  if (x <= 0) return 0;
  if (x < attack) return smooth(x / attack);
  return (1 - clamp((x - attack) / release)) ** 3;
}

/**
 * What overshoots and settles: a damped swing, 0 at 0, `cycles` there-and-backs,
 * gone by `span`. Multiply by an amplitude and add it to a resting position.
 * The first swing is forward, as of something that arrived with momentum.
 */
export function ring(x: number, cycles = 2, span = 0.6): number {
  if (x <= 0 || x >= span) return 0;
  const u = x / span;
  return Math.sin(TAU * cycles * u) * (1 - u) ** 2;
}

/**
 * The second's gait: how far a hand has got from this second to the next, `sf`
 * of the way through this one. Every gait is 0 at 0 and reaches 1 as the second
 * ends, so the reading is always true on the beat and never jumps at it.
 *
 *   hand = (second + ADVANCE.tick(sf)) / 60
 */
export const ADVANCE = {
  /** Never stops. */
  sweep: (sf: number) => sf,
  /** Holds for the whole second and is simply there at the next: dead-beat. */
  step: (_sf: number) => 0,
  /** Holds, then goes in the last `lead` of the second and lands on the beat. */
  tick: (sf: number, lead = 0.2) => (sf < 1 - lead ? 0 : easeInOut((sf - (1 - lead)) / lead)),
} as const;

export type Gait = keyof typeof ADVANCE;

/**
 * A tick that arrives moving. Nought until the last `lead` of the second, then
 * on to 1, landing on the beat at `speed`, in steps a second.
 *
 * It is for a hand that is going to carry past the mark. `ADVANCE.tick` lands
 * softly, at no speed, and an overshoot that then leaves at full speed is not a
 * hand carrying past: it is a hand that stopped and was knocked. Give this the
 * speed the overshoot leaves at (`ringSpeed`), and the hand goes through the
 * beat without stopping, which is what carrying past is.
 *
 * At no speed it is a soft landing. Up to three steps of speed over the lead it
 * is the one cubic that starts from rest and lands at that speed; past that a
 * cubic would draw back before it went, so it is a power, which does not.
 */
export function strike(sf: number, lead = 0.2, speed = 0): number {
  if (sf < 1 - lead) return 0;
  const u = clamp((sf - (1 - lead)) / lead);
  // The slope it lands with, in its own terms: the whole step over the lead.
  const slope = Math.max(0, speed * lead);
  return slope <= 3 ? (3 - slope) * u * u + (slope - 2) * u * u * u : u ** slope;
}

/** The speed `amount * ring(x, cycles, span)` leaves the beat at. */
export const ringSpeed = (amount: number, cycles = 2, span = 0.6) => (amount * TAU * cycles) / span;

/**
 * The second hand of Hilfiker's Swiss railway clock: round in 58.5 seconds, then
 * it waits at the top for the minute to turn. Given how far through the minute
 * it is, how far round the hand is.
 */
export const stopToGo = (mf: number, lap = 58.5) => Math.min(1, (mf * 60) / lap);

/**
 * A fixed scatter in [0, 1) for the nth of many: a delay, a size or a direction
 * of its own for each, decided by its number and not by a generator, so that it
 * is the same on every frame. cells.svelte staggers its dots with exactly this.
 */
export function scatter(n: number, salt = 0): number {
  const x = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}
