/**
 * Where everything is at a moment: the motion of a readout, with no drawing in it.
 *
 * A pose is a function of the spec and the time. All the effects end up here as
 * a handful of numbers, and the marks only draw what they are told, which is what
 * lets a test say the two rules out loud: the same time gives the same pose, and
 * on a whole second the pose on the top rung is the pose on the bottom one.
 *
 * That second rule decides how the turn of the minute is done. At 60.0 the second
 * reads nought and nothing may be left over, so a fill cannot start to empty then.
 * It empties *into* the beat: in the last half second its tail runs after its head
 * and catches it at twelve. The same for a bead flying back along an open path.
 *
 * A path with two ends asks for more. What is left when the tail has caught the
 * head is a dot, at the far end, and at 60.0 it has to be at the near one. So it
 * goes out there while another comes up here (`gone`), and the two change places
 * on the beat. Unless something is tied to it: the corner of a hull cannot be in
 * two places, and then the dot flies back as a bead does.
 */
import {
  ADVANCE,
  bump,
  clamp,
  easeInOut,
  lerp,
  ring,
  ringSpeed,
  smooth,
  stopToGo,
  strike,
} from "../motion.ts";
import type { Phases } from "../phases.ts";
import type { Juice, Rank } from "../types.ts";
import { isOpen } from "./path.ts";
import { MOST, type Effect, type EffectId, type ReadoutSpec } from "./spec.ts";

export interface MarkPose {
  /** How far along its path the mark is. May go a little past either end on a closed one. */
  at: number;
  /** Where a fill starts: 0 but for the moment it drains. */
  from: number;
  /** Times its own size. 1 at rest. */
  size: number;
  /** How far it has gone out where it is, and come up at the start of its path: 0 to 1. */
  gone: number;
}

export interface Pose {
  hour: MarkPose;
  minute: MarkPose;
  second: MarkPose;
  /** How much of a wake there is behind the second, 0 to 1. */
  wake: number;
  /** Light on what the second has just reached, 0 to 1. */
  flash: number;
  /** Light round the second's mark, 0 to 1. */
  glow: number;
  /** How far out the ring that leaves the second has got, 0 (not there) to 1 (gone). */
  ripple: number;
  /** How far the sides of the hull are bowed, either way: about -1 to 1. */
  flex: number;
  /** Light on the lanes, one after another. */
  cascade: Record<Rank, number>;
  /** How far each lane has given, inward, one after another. */
  nod: Record<Rank, number>;
  /** How far through the clearing of the cells: each goes at a time of its own. */
  scatter: number;
  /** 0 to 1 in the second after the minute turns. */
  burst: number;
  collapse: number;
  /** A light going once round each lane as the minute turns: 0 to 1. */
  lap: number;
  /** What crosses now and then: which crossing this is, and how far over it has got. */
  visitor: { nth: number; at: number };
}

/** Effects a face has on, at a rung. */
export function lit(spec: ReadoutSpec, juice: Juice) {
  const on = new Map<EffectId, Effect>();
  for (const effect of spec.effects) if (effect.rung <= juice) on.set(effect.id, effect);
  return on;
}

/** Marks that show the way they have come, and so have something to drain. */
const trails = new Set(["fill", "sector", "cells", "comet"]);

/** How often the visitor comes by, in seconds. Not a divisor of a minute, so it
 *  is never twice in the same place on the dial. */
const VISIT = 13;

export function poseOf(spec: ReadoutSpec, p: Phases, juice: Juice = spec.juice): Pose {
  const on = lit(spec, juice);
  const { sf } = p;
  const now = p.second % 60;
  /** Seconds since the minute turned, for the first of them. Not at the very
   *  start: nothing turned, a track began. */
  const turned = p.minute > 0 && now === 0 ? sf : 0;

  // What builds through the second half of a minute, and is gone after it.
  const tension = on.get("tension");
  const tenseAt = (mf: number) => (tension ? 1 + tension.gain * smooth(mf, 0.4, 1) : 1);
  const tense = tenseAt(p.mf);

  // ── The second ──
  const still = spec.gait === "tick" || spec.gait === "step";
  let advance = still ? ADVANCE.step(sf) : ADVANCE.sweep(sf);
  const open = isOpen(spec.lanes.second);
  const settle = on.get("settle");
  /** How far past the mark a second is carried, on the beat that starts it. */
  const carried = (second: number, mf: number) => {
    // Nothing arrives at the start of a track; and on a path with two ends the
    // mark comes to the turn from the other way, or was not there before it. To
    // carry on from either would be a knock out of nowhere.
    if (!settle || second === 0 || (open && second % 60 === 0)) return 0;
    return 0.32 * settle.gain * Math.min(tenseAt(mf), 1.6);
  };
  const ease = on.get("ease");
  if (ease && spec.gait === "tick") {
    // It lands at the speed it is about to leave at, which is the coming beat's.
    const coming = carried(p.second + 1, ((now + 1) % 60) / 60);
    advance =
      settle && coming
        ? strike(sf, ease.span, ringSpeed(coming, 2, settle.span))
        : ADVANCE.tick(sf, ease.span);
  }
  // A sweep that hurries and waits, once a second, and is on time at each beat.
  const surge = on.get("surge");
  if (surge && !still) advance += 0.11 * surge.gain * Math.sin(Math.PI * 2 * sf);
  if (settle) advance += carried(p.second, p.mf) * ring(sf, 2, settle.span);
  const true60 = (now + advance) / 60;
  let at = spec.gait === "stop-to-go" ? stopToGo(clamp(true60)) : true60;

  // ── The turn of the minute, before it comes ──
  const kind = spec.marks.second.kind;
  let from = 0;
  const drain = on.get("drain");
  let gone = 0;
  if (drain && now === 59 && trails.has(kind)) {
    at = clamp(at);
    const tied = spec.link !== "none" && spec.link !== "blend";
    // Where there is something still to do after it, it is done before the beat.
    const end = !open ? 1 : tied ? 0.5 : 0.82;
    const span = Math.min(drain.span, end - 0.05);
    const caught = easeInOut((sf - (end - span)) / span);
    if (open && tied) at = lerp(at, 0, easeInOut((sf - end) / (1 - end)));
    else if (open) gone = smooth(sf, 0.7, 1);
    from = at * caught;
  }
  const flyback = on.get("flyback");
  if (flyback && now === 59 && open && !trails.has(kind)) {
    at = lerp(at, 0, easeInOut((sf - (1 - flyback.span)) / flyback.span));
  }

  // ── The other two, answering ──
  const follow = on.get("follow");
  // Later and smaller the heavier the mark: it is being tugged, not driven.
  const tug = (delay: number, amount: number) =>
    follow ? amount * follow.gain * ring(sf - delay, 1.5, follow.span) : 0;
  const kick = on.get("kick");
  const kicked = kick ? kick.gain * ring(turned, 2, kick.span) : 0;

  const swell = on.get("swell");
  const pulse = swell ? 0.3 * swell.gain * tense * bump(sf, 0.07, swell.span) : 0;
  const breathe = on.get("breathe");
  // Up on one second and down on the next: nought at every whole one.
  const breath = breathe ? 0.045 * breathe.gain * Math.sin(Math.PI * p.elapsed) : 0;
  const size = (extra: number) => clamp(1 + extra, 0.6, MOST);

  const glow = on.get("glow");
  const cascade = on.get("cascade");
  const wave = (delay: number) =>
    cascade ? cascade.gain * bump(sf - delay, 0.1, cascade.span) : 0;

  const nod = on.get("nod");
  const dip = (delay: number) => (nod ? nod.gain * bump(sf - delay, 0.12, nod.span) : 0);

  const nth = Math.floor(p.second / VISIT);
  const visiting = on.has("visitor") && p.second % VISIT === VISIT - 4;

  return {
    hour: { at: p.h + tug(0.1, 0.0022), from: 0, size: size(breath), gone: 0 },
    minute: {
      at: p.m + tug(0.05, 0.004) + 0.012 * kicked,
      from: 0,
      size: size(breath + 0.35 * (kick ? kick.gain * bump(turned, 0.08, kick.span) : 0)),
      gone: 0,
    },
    second: { at, from, size: size(breath + pulse), gone },
    wake: on.has("wake") ? bump(sf, 0.1, on.get("wake")!.span) : 0,
    flash: on.has("flash") ? bump(sf, 0.07, on.get("flash")!.span) : 0,
    glow: glow ? clamp(0.55 * glow.gain * tense * bump(sf, 0.12, glow.span)) : 0,
    ripple: on.has("ripple") ? clamp(sf / on.get("ripple")!.span) % 1 : 0,
    flex: on.has("flex") ? on.get("flex")!.gain * ring(sf, 1.5, on.get("flex")!.span) : 0,
    cascade: { second: wave(0), minute: wave(0.1), hour: wave(0.2) },
    nod: { second: dip(0), minute: dip(0.08), hour: dip(0.16) },
    scatter:
      on.has("scatter") && now === 59
        ? clamp((sf - (1 - on.get("scatter")!.span)) / on.get("scatter")!.span)
        : 0,
    burst: on.has("burst") ? clamp(turned / on.get("burst")!.span) % 1 : 0,
    collapse: on.has("collapse") ? clamp(turned / on.get("collapse")!.span) % 1 : 0,
    lap: on.has("lap") ? clamp(turned / on.get("lap")!.span) % 1 : 0,
    visitor: { nth, at: visiting ? sf : 0 },
  };
}
