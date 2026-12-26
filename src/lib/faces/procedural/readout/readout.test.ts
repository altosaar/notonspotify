/**
 * What a readout has to be beyond what every procedural face has to be (see
 * ../procedural.test.ts): only what the table allows, still on the beat, whole
 * across the turn of a minute, and able to say the seven mirrors it came from.
 */
import { describe, expect, it } from "vitest";
import { phases } from "../phases.ts";
import { RANKS } from "../skin.ts";
import type { Juice } from "../types.ts";
import { dashes } from "./draw.ts";
import { DEALS } from "./effects.ts";
import readout, { PRESETS } from "./index.ts";
import { curveOf } from "./path.ts";
import { poseOf } from "./pose.ts";
import { EFFECTS, MOST, type EffectId } from "./spec.ts";
import { faults } from "./table.ts";

const specs = Array.from({ length: 1000 }, (_, i) => readout.generate(String(i + 1)));
const some = specs.slice(0, 250);
const at = (elapsed: number) => phases({ elapsed, hours: 5.7 });

describe("a thousand readouts", () => {
  it("have nothing in them the table forbids, and nothing touching", () => {
    for (const spec of specs) expect(faults(spec), `seed ${spec.seed}`).toEqual([]);
  });

  it("are dealt only effects that have something to act on, on their own rung", () => {
    for (const spec of specs) {
      const ids = spec.effects.map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const { id, rung, span } of spec.effects) {
        expect(rung).toBe(EFFECTS[id]);
        expect(DEALS[id].fits(spec), `seed ${spec.seed}: ${id}`).toBe(true);
        // Past a second it would still be going at the next beat.
        expect(span).toBeLessThanOrEqual(1);
      }
      for (const rung of [1, 2, 3, 4])
        expect(
          ids.some((id) => EFFECTS[id] === rung),
          `seed ${spec.seed}: rung ${rung}`,
        ).toBe(true);
    }
  });

  it("use every layout and every effect", () => {
    expect(new Set(specs.map((spec) => spec.layout)).size).toBe(5);
    const dealt = new Set(specs.flatMap((spec) => spec.effects.map(({ id }) => id)));
    expect([...dealt].sort()).toEqual((Object.keys(EFFECTS) as EffectId[]).sort());
  });
});

describe("the pose", () => {
  const faces = [...some, ...Object.values(PRESETS)];

  it("on a whole second is the same on every rung: at rest, and un-lit", () => {
    const flat = (value: unknown): number[] =>
      typeof value === "number" ? [value] : Object.values(value as object).flatMap(flat);
    for (const spec of faces) {
      for (const t of [0, 1, 9, 30, 59, 60, 61, 90, 3600]) {
        const dry = flat(poseOf(spec, at(t), 0));
        for (const rung of [1, 2, 3, 4] as Juice[]) {
          const juiced = flat(poseOf(spec, at(t), rung));
          for (const [i, value] of juiced.entries())
            expect(value, `${spec.seed} rung ${rung} at ${t}s, number ${i}`).toBeCloseTo(
              dry[i]!,
              9,
            );
        }
      }
    }
  });

  it("goes from one second to the next without a jump, unless it is a dead beat", () => {
    for (const spec of faces) {
      if (spec.gait === "step") continue;
      const closed = curveOf(spec.lanes.second).closed;
      for (const t of [10, 35, 60, 120]) {
        const before = poseOf(spec, at(t - 0.0002), 4).second;
        const after = poseOf(spec, at(t + 0.0002), 4).second;
        // On a closed path 1 is 0. A fill has nothing between its ends either way.
        const gone = Math.abs(before.at - after.at);
        const near = closed ? Math.min(gone, 1 - gone) : gone;
        const empty = before.at - before.from < 0.001 && after.at - after.from < 0.001;
        if (!empty) expect(near, `${spec.seed} at ${t}s`).toBeLessThan(0.002);
      }
    }
  });

  it("never makes a mark larger than the room left for it", () => {
    for (const spec of faces)
      for (let t = 40; t < 62; t += 0.07) {
        const pose = poseOf(spec, at(t), 4);
        for (const rank of RANKS) expect(pose[rank].size).toBeLessThanOrEqual(MOST);
      }
  });
});

describe("the presets", () => {
  it("come back from the seed that names them", () => {
    for (const name of Object.keys(PRESETS)) {
      const spec = readout.generate(`like:${name}`);
      expect(spec).toEqual(PRESETS[name]);
      expect(JSON.parse(JSON.stringify(spec))).toEqual(spec);
    }
    expect(Object.keys(PRESETS)).toHaveLength(7);
  });

  it("are combinations the grammar allows, if not always at its distances", () => {
    // Their margins are their authors': tria's sides meet at the corners.
    const spacing = /from the edge$|apart$/;
    for (const spec of Object.values(PRESETS))
      expect(
        faults(spec).filter((fault) => !spacing.test(fault)),
        spec.seed,
      ).toEqual([]);
  });
});

describe("cells", () => {
  it("are a dash pattern that starts on the first one shown", () => {
    expect(dashes(4, 0.1, (i) => i === 1 || i === 2)).toEqual({
      "stroke-dasharray": "0.10000 0.15000 0.10000 2.00000",
      "stroke-dashoffset": "-0.32500",
    });
    // A pattern may not open with a dash of no length: a round cap would draw it.
    expect(dashes(4, 0, () => false)["stroke-dashoffset"]).toBe(0.5);
  });
});
