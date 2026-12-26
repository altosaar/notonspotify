/**
 * What a readout has to be beyond what every procedural face has to be (see
 * ../procedural.test.ts): only what the table allows, still on the beat, whole
 * across the turn of a minute, and able to say the seven mirrors it came from.
 */
import { describe, expect, it, vi } from "vitest";
import { phases } from "../phases.ts";
import { rng } from "../seed.ts";
import { RANKS } from "../skin.ts";
import type { Juice } from "../types.ts";
import { dashes } from "./draw.ts";
import { DEALS, dealEffects } from "./effects.ts";
import readout, { PRESETS } from "./index.ts";
import { curveOf, type Path } from "./path.ts";
import { poseOf } from "./pose.ts";
import { EFFECTS, MOST, type EffectId, type Mark, type ReadoutSpec } from "./spec.ts";
import { faults } from "./table.ts";

// Hundreds of faces are built and drawn in here. That is a second or three on a
// laptop, and a runner on GitHub is several times slower. This suite stands
// between a push to main and the deploy, so none of it is left to the default
// five seconds.
vi.setConfig({ testTimeout: 60_000 });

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
      const { kind } = spec.marks.second;
      for (const t of [10, 35, 60, 120]) {
        const before = poseOf(spec, at(t - 0.0002), 4).second;
        const after = poseOf(spec, at(t + 0.0002), 4).second;
        // On a closed path 1 is 0. On an open one a mark may change places with its
        // successor, when it has gone out altogether; and cells have no head, so
        // with none lit there is nothing to be anywhere. What is drawn at the turn
        // is looked at below.
        const gone = Math.abs(before.at - after.at);
        const near = closed ? Math.min(gone, 1 - gone) : gone;
        const swapped = before.gone > 0.999 && after.gone === 0;
        const unlit = kind === "cells" && before.at - before.from < 0.001 && after.at < 0.001;
        if (!swapped && !unlit) expect(near, `${spec.seed} at ${t}s`).toBeLessThan(0.002);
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

describe("a tick that settles", () => {
  const ticking = specs.filter((spec) => spec.gait === "tick");
  const settling = ticking.filter((spec) => spec.effects.some(({ id }) => id === "settle"));
  /** In steps a second, just before a beat and just after it, whichever way round
   *  the path it is: past twelve is not a lap back. */
  const speeds = (spec: ReadoutSpec, beat: number, juice: Juice) => {
    const h = 1e-5;
    const where = (t: number) => poseOf(spec, at(t), juice).second.at * 60;
    const over = (a: number, b: number) => {
      const gone = where(b) - where(a);
      return (gone < -30 ? gone + 60 : gone > 30 ? gone - 60 : gone) / (b - a);
    };
    return [over(beat - 2 * h, beat - h), over(beat + h, beat + 2 * h)] as const;
  };
  const tense = settling.filter((spec) => spec.effects.some(({ id }) => id === "tension"));

  it("goes through the beat at one speed, early in a minute and late in it", () => {
    expect(settling.length).toBeGreaterThan(100);
    expect(tense.length).toBeGreaterThan(20);
    for (const spec of settling)
      for (const juice of [2, 3, 4] as Juice[])
        for (const beat of [1, 10, 45, 59, 61]) {
          const [before, after] = speeds(spec, beat, juice);
          const where = `seed ${spec.seed} rung ${juice} at ${beat}s`;
          expect(after, where).toBeGreaterThan(1);
          expect(Math.abs(before - after) / after, where).toBeLessThan(0.2);
        }
    // And it is faster late in the minute, or tension was not in it.
    for (const spec of tense)
      expect(speeds(spec, 59, 4)[0]).toBeGreaterThan(1.1 * speeds(spec, 10, 4)[0]);
  });

  it("goes through the turn of a closed path too, and comes to rest at an open one's", () => {
    for (const spec of settling)
      for (const juice of [2, 4] as Juice[]) {
        const [before, after] = speeds(spec, 60, juice);
        const where = `seed ${spec.seed} rung ${juice}`;
        if (curveOf(spec.lanes.second).closed) {
          expect(after, where).toBeGreaterThan(1);
          expect(Math.abs(before - after) / after, where).toBeLessThan(0.2);
        } else {
          expect(Math.abs(before), where).toBeLessThan(0.1);
          expect(Math.abs(after), where).toBeLessThan(0.1);
        }
      }
  });

  it("lands softly on rung 1, and on any rung without it, and at the start of a track", () => {
    for (const spec of ticking) {
      const rungs: Juice[] = settling.includes(spec) ? [1] : [1, 2, 3, 4];
      for (const juice of rungs)
        for (const speed of speeds(spec, 10, juice))
          expect(Math.abs(speed), `seed ${spec.seed} rung ${juice}`).toBeLessThan(0.1);
    }
    for (const spec of settling) {
      const moved = poseOf(spec, at(0.05), 4).second.at;
      expect(moved, `seed ${spec.seed}`).toBe(0);
    }
  });
});

/** A round thing on the picture: where, and how big. */
type Stamp = { x: number; y: number; r: number };

/** What a face shows of its second at a moment, as stamps, read off the DOM. */
function drawn(spec: ReadoutSpec, elapsed: number): Stamp[] {
  const host = document.createElement("div");
  const handle = readout.build(spec).mount(host, { elapsed, hours: 5.7 });
  const curve = curveOf(spec.lanes.second);
  const out: Stamp[] = [];
  const num = (e: Element, name: string, otherwise = 1) =>
    Number(e.getAttribute(name) ?? otherwise);
  for (const e of handle.root.querySelectorAll("svg path, svg circle, svg rect")) {
    let seen = num(e, "stroke-opacity");
    let k = 1;
    let where: { x: number; y: number } | null = null;
    let second = false;
    for (let p: Element | null = e; p && p.tagName !== "svg"; p = p.parentElement) {
      if (p.tagName === "defs" || p.getAttribute("visibility") === "hidden") seen = 0;
      seen *= num(p, "opacity");
      const moved = /^translate\((\S+) (\S+)\) rotate\(\S+\) scale\((\S+)\)/.exec(
        p.getAttribute("transform") ?? "",
      );
      if (moved) {
        where = { x: Number(moved[1]), y: Number(moved[2]) };
        k = Number(moved[3]);
      }
      second ||= [p.getAttribute("fill"), p.getAttribute("stroke")].includes(INK);
    }
    if (!second || seen < 0.01) continue;
    const width = num(e, "stroke-width", 0);
    const dash = e.getAttribute("stroke-dasharray")?.split(" ").map(Number);
    if (where) out.push({ ...where, r: k * (num(e, "r", 0) || 5) });
    else if (dash) {
      const round = e.getAttribute("stroke-linecap") === "round";
      const offset = Number(
        e.getAttribute("stroke-dashoffset") ??
          e.parentElement!.getAttribute("stroke-dashoffset") ??
          0,
      );
      let from = -offset;
      for (let i = 0; i < dash.length; i += 2) {
        const to = from + dash[i]!;
        const [a, b] = [Math.max(0, from), Math.min(1, to)];
        if (b >= a && (round || b - a > 1e-4))
          for (let u = a; u <= b + 1e-9; u += 0.01) out.push({ ...curve.at(u), r: width / 2 });
        from = to + (dash[i + 1] ?? 0);
      }
    } else if (e.tagName === "circle") {
      out.push({ x: num(e, "cx", 0), y: num(e, "cy", 0), r: num(e, "r", 0) });
    } else {
      // A hand, or a side of the link: where it ends.
      const [, x, y] = /L(\S+) ([^LMAZ\s]+)Z?$/.exec(e.getAttribute("d") ?? "") ?? [];
      if (x) out.push({ x: Number(x), y: Number(y), r: width / 2 });
    }
  }
  handle.destroy();
  return out.filter(({ r }) => r > 0.05);
}
const INK = "#123456";

describe("the turn of the minute on a path with two ends", () => {
  const span: [number, number] = [0.7, 0.95];
  const paths: Record<string, Path> = {
    arc: { shape: "arc", x: 100, y: 100, r: 70, sweep: 240 },
    segment: { shape: "segment", x1: 30, y1: 100, x2: 170, y2: 100 },
    "part of a circle": { shape: "circle", x: 100, y: 100, r: 70, span },
    "part of a square": {
      shape: "polygon",
      x: 100,
      y: 100,
      r: 80,
      sides: 4,
      corner: 0,
      flat: false,
      span,
    },
  };
  const marks: Record<string, Mark> = {
    bead: { kind: "bead", shape: "dot", size: 10 },
    fill: { kind: "fill", width: 6, head: 0 },
    "fill with a head": { kind: "fill", width: 4, head: 9 },
    comet: { kind: "comet", width: 4, length: 0.3, head: 8 },
    hand: { kind: "hand", width: 3, inner: 0, tip: 6 },
    cells: { kind: "cells", count: 60, cell: "tick", width: 12, idle: 6 },
  };
  const face = (path: Path, mark: Mark, more: Partial<ReadoutSpec>): ReadoutSpec => {
    const base = PRESETS.isochron!;
    const spec: ReadoutSpec = {
      ...base,
      palette: { ...base.palette, second: INK },
      lanes: { hour: path, minute: path, second: path },
      marks: { ...base.marks, second: mark },
      link: "none",
      furniture: { ...base.furniture, plate: "none" },
      ...more,
    };
    return { ...spec, effects: dealEffects(rng("turn"), spec) };
  };
  /** The furthest anything in one picture is from the nearest thing of its size in the other. */
  const apart = (a: Stamp[], b: Stamp[]) => {
    const one = (from: Stamp[], to: Stamp[]) =>
      Math.max(
        0,
        ...from.map((p) =>
          Math.min(200, ...to.map((q) => Math.hypot(p.x - q.x, p.y - q.y) + Math.abs(p.r - q.r))),
        ),
      );
    return Math.max(one(a, b), one(b, a));
  };

  for (const [name, mark] of Object.entries(marks))
    it(`leaves a ${name} where it was a moment before`, () => {
      for (const [where, path] of Object.entries(paths))
        for (const gait of ["sweep", "tick", "step"] as const)
          for (const cap of ["round", "butt"] as const)
            for (const juice of [1, 2, 3, 4] as Juice[]) {
              const spec = face(path, mark, { gait, cap, juice });
              const gap = apart(drawn(spec, 59.9995), drawn(spec, 60));
              expect(gap, `${where}, ${gait}, ${cap}, rung ${juice}`).toBeLessThan(0.5);
            }
    });

  it("takes the link with it, where one is tied to the mark", () => {
    for (const link of ["hull", "chords", "spokes"] as const)
      for (const mark of [marks.bead!, marks.comet!]) {
        const spec = face(paths.arc!, mark, { link, juice: 1 });
        const { at, gone } = poseOf(spec, at60(-0.0005), 1).second;
        expect([gone, Math.round(at * 1000)], `${link}, ${mark.kind}`).toEqual([0, 0]);
        expect(apart(drawn(spec, 59.9995), drawn(spec, 60))).toBeLessThan(0.5);
      }
  });

  it("is a jump on rung 0, which is what dry means, and what this can see", () => {
    for (const mark of [marks.bead!, marks.fill!, marks.comet!]) {
      const spec = face(paths.arc!, mark, { cap: "round", juice: 0 });
      expect(apart(drawn(spec, 59.9995), drawn(spec, 60)), mark.kind).toBeGreaterThan(20);
    }
  });
});
const at60 = (by: number) => at(60 + by);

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
