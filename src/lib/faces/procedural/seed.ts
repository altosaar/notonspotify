/**
 * Randomness that can be asked for again.
 *
 * A face is grown from a seed, which is any string: a number counted up by the
 * gallery, or one day a track's address, so that a track always wears the clock
 * that is its own. Math.random() is never used on the way from seed to spec —
 * the same seed has to give the same face on every machine and after every
 * reload.
 *
 * `fork` is what keeps a generator editable. Draw the palette from
 * `rng.fork("palette")` and the layout from `rng.fork("layout")` and a new
 * question asked of one stream does not shift the answers of the other; with a
 * single stream, adding one draw anywhere reshuffles every face after it.
 */

export interface Rng {
  /** [0, 1). */
  (): number;
  /** [min, max). */
  range(min: number, max: number): number;
  /** A whole number, both ends included. */
  int(min: number, max: number): number;
  /** True with probability p. */
  chance(p: number): boolean;
  pick<T>(items: readonly T[]): T;
  /** One of the items, each as likely as its weight says. */
  weighted<T>(items: readonly (readonly [item: T, weight: number])[]): T;
  /** A new array, in a new order. */
  shuffle<T>(items: readonly T[]): T[];
  /** Roughly normal, by summing: mean 0, and almost never past ±1. */
  bell(): number;
  /** A stream of its own for one named part, independent of this one's draws. */
  fork(label: string): Rng;
}

/** cyrb128: a string to 128 well-mixed bits. */
function hash(text: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  return [h1 >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

export function rng(seed: string): Rng {
  let [a, b, c, d] = hash(seed);
  // sfc32: small, fast, and passes the tests that matter at this size.
  const next = (() => {
    a |= 0;
    b |= 0;
    c |= 0;
    d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  }) as Rng;
  // The first few outputs of any small generator lean on the seed.
  for (let i = 0; i < 12; i++) next();

  next.range = (min, max) => min + next() * (max - min);
  next.int = (min, max) => Math.floor(next.range(min, max + 1));
  next.chance = (p) => next() < p;
  next.pick = (items) => items[Math.floor(next() * items.length)]!;
  next.weighted = (items) => {
    const total = items.reduce((sum, [, weight]) => sum + weight, 0);
    let at = next() * total;
    for (const [item, weight] of items) {
      at -= weight;
      if (at < 0) return item;
    }
    return items[items.length - 1]![0];
  };
  next.shuffle = (items) => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j]!, out[i]!];
    }
    return out;
  };
  next.bell = () => (next() + next() + next() + next() - 2) / 2;
  // Named off the seed and not off this stream's position, so a fork is the
  // same stream whenever in the generator it is asked for.
  next.fork = (label) => rng(`${seed}\u0000${label}`);
  return next;
}

/** A float as a spec should hold it: short enough to read, and the same after
 *  a trip through JSON. */
export const round = (value: number, places = 3): number => {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
};
