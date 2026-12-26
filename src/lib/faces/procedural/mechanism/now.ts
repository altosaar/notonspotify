/**
 * A moment, as a machine is told it: where each rank has got to, with the
 * second's gait and every effect on it already worked out.
 *
 * A pure function of the spec and the time. That is what lets a wake be drawn by
 * asking where the second *was*: there is nothing to remember, only an earlier
 * moment to tell.
 */
import { ADVANCE, bump, ring, ringSpeed, scatter, smooth, stopToGo, strike } from "../motion.ts";
import { phases } from "../phases.ts";
import type { EffectKind, MechanismSpec } from "./spec.ts";

export interface Now {
  elapsed: number;
  hours: number;
  /** Turns of their own dials. The second's has its gait, its settle and its
   *  extra lap in it, so it can be a little under 0 or over 1: for an angle. */
  h: number;
  m: number;
  s: number;
  /** The second again with none of that but the gait, 0 to 1: for a length. */
  along: number;
  /** Which second of its minute, which since the start, and how far through. */
  n: number;
  count: number;
  sf: number;
  minute: number;
  mf: number;
  /** Whether motion has mass: rung 1 and up. */
  eased: boolean;
  /** 0 on the beat, over and back twice, gone by half way. In seconds. */
  kick: number;
  /** 0 on the beat, up at once and gone in half a second. */
  pulse: number;
  /** 0 on the beat and 1 between two. */
  breath: number;
  /** 1, or up to about twice that by the end of a minute. */
  boost: number;
  /** How long ago the minute turned, for the first second of one. Otherwise 0. */
  turned: number;
  /** One beat in about twenty. */
  rare: boolean;
}

/** How much of an effect is on, on the rung this spec asks for. */
export function amount(spec: MechanismSpec, kind: EffectKind): number {
  const effect = spec.effects.find((e) => e.kind === kind);
  return effect && spec.juice >= effect.rung ? effect.amount : 0;
}

/** The overshoot of a settle: there and back twice, over in this much of a second. */
const CYCLES = 2;
const SPAN = 0.55;

export function teller(spec: MechanismSpec) {
  const on = (kind: EffectKind) => amount(spec, kind);
  const eased = on("ease") > 0;
  const [settle, pulse, tension, flourish, stumble] = [
    on("settle"),
    on("pulse"),
    on("tension"),
    on("flourish"),
    on("stumble"),
  ];

  const isRare = (count: number) => stumble > 0 && scatter(count, 3) < 0.05;
  const boostAt = (mf: number) => 1 + tension * mf * mf;
  /** How far past the mark a beat is carried, in steps, before `ring` has shaped it. */
  const carry = (count: number, mf: number) =>
    0.36 * settle * boostAt(mf) * (isRare(count) ? 2.6 : 1);

  return (elapsed: number, hours: number): Now => {
    const p = phases({ elapsed, hours });
    const { sf, mf } = p;
    const n = p.second % 60;
    let go = sf;
    if (spec.gait === "tick") {
      if (!eased) go = ADVANCE.step(sf);
      else if (settle === 0) go = ADVANCE.tick(sf, spec.lead);
      else {
        // It is going to carry past the next beat, so it has to get there at the
        // speed it will leave at: that beat's, with that beat's tension on it.
        const next = p.second + 1;
        const speed = ringSpeed(carry(next, (next % 60) / 60), CYCLES, SPAN);
        go = strike(sf, spec.lead, speed);
      }
    }
    if (spec.gait === "glide" && eased) go = smooth(sf);
    const along = spec.gait === "stop-to-go" ? stopToGo(mf) : (n + go) / 60;

    const boost = boostAt(mf);
    const rare = isRare(p.second);
    const kick = carry(p.second, mf) * ring(sf, CYCLES, SPAN);
    // The minute did not turn when the track began.
    const turned = n === 0 && p.minute > 0 ? sf : 0;
    // A whole extra lap, so it ends where it started.
    const lap = flourish > 0 ? smooth(turned / 0.9) : 0;

    return {
      elapsed: p.elapsed,
      hours,
      h: p.h,
      m: p.m,
      s: along + kick / 60 + lap,
      along,
      n,
      count: p.second,
      sf,
      minute: p.minute,
      mf,
      eased,
      kick,
      pulse: pulse * boost * (rare ? 1.5 : 1) * bump(sf, 0.07, 0.42),
      breath: Math.sin(Math.PI * sf) ** 2,
      boost,
      turned,
      rare,
    };
  };
}

/**
 * How far along a rail something is that has to go back to the start when the
 * minute turns. Dry, it runs to the end and is then at the start. With mass, it
 * spends the last second of the minute travelling back, and is there on the beat.
 */
export function rail(now: Now, go = now.sf): number {
  if (now.eased && now.n === 59) return (59 / 60) * (1 - smooth(go));
  return (now.n + go) / 60;
}
