/**
 * What every procedural face has to be, whichever system grew it and whatever
 * its seed.
 *
 * Run over a lot of seeds on purpose. A generator's faults are in the faces
 * nobody has looked at: the one arc whose length divides by zero, the one seed
 * that draws its hand off the box. What a face looks like is for /procedural on
 * the dev server; this is what can be known without looking.
 */
import { describe, expect, it } from "vitest";
import type { FaceHandle } from "../kit.ts";
import { SYSTEMS, withJuice } from "./index.ts";
import { SYSTEM_IDS } from "./names.ts";
import { ADVANCE, bump, ring, stopToGo } from "./motion.ts";
import { phases } from "./phases.ts";
import { rng } from "./seed.ts";
import type { Juice, Spec, System } from "./types.ts";

const SEEDS = Array.from({ length: 60 }, (_, i) => String(i + 1));
const RUNGS: Juice[] = [0, 1, 2, 3, 4];
/** Halfway through a 23-track playlist, as the mirrors' test has it. */
const HOURS = (11 / 23) * 12;
/**
 * The moments a face is most likely to trip on: the very start, mid-tick, the
 * instant before and after a second and a minute turn, an hour, and beyond one.
 */
const TIMES = [0, 0.25, 0.999, 1, 30.5, 59.999, 60, 60.03, 125.5, 3599.999, 3600, 7325.25];

function mounted(system: System, spec: Spec, elapsed = 0) {
  const host = document.createElement("div");
  document.body.append(host);
  const handle: FaceHandle = system.build(spec).mount(host, { elapsed, hours: HOURS });
  const at = (t: number) => {
    handle.update({ elapsed: t, hours: HOURS });
    // Every mount has ids of its own (see `id` in ./mount.ts). Taken out, so
    // that two mounts of one face can be compared.
    return host.innerHTML.replace(/procedural-\d+-/g, "procedural-#-");
  };
  const down = () => {
    handle.destroy();
    host.remove();
  };
  return { host, handle, at, down };
}

describe("the seed", () => {
  it("gives the same stream for the same seed, and another for another", () => {
    const draw = (seed: string) => Array.from({ length: 8 }, rng(seed));
    expect(draw("a")).toEqual(draw("a"));
    expect(draw("a")).not.toEqual(draw("b"));
  });

  it("forks a stream that does not depend on what was drawn before it", () => {
    const fresh = rng("a").fork("palette")();
    const used = rng("a");
    for (let i = 0; i < 7; i++) used();
    expect(used.fork("palette")()).toBe(fresh);
  });

  it("stays in range", () => {
    const r = rng("range");
    for (let i = 0; i < 500; i++) {
      expect(r()).toBeGreaterThanOrEqual(0);
      expect(r()).toBeLessThan(1);
      const n = r.int(3, 5);
      expect([3, 4, 5]).toContain(n);
    }
  });
});

describe("motion with no memory", () => {
  it("is at rest on the beat: every effect reads 0 when its clock does", () => {
    expect(ADVANCE.sweep(0)).toBe(0);
    expect(ADVANCE.step(0)).toBe(0);
    expect(ADVANCE.tick(0)).toBe(0);
    expect(bump(0)).toBe(0);
    expect(ring(0)).toBe(0);
    expect(stopToGo(0)).toBe(0);
  });

  it("gets a ticking hand to the next second as this one ends, without a jump", () => {
    expect(ADVANCE.tick(0.9999)).toBeCloseTo(1, 3);
    expect(ADVANCE.sweep(0.9999)).toBeCloseTo(1, 3);
    // And nothing is still in flight by then.
    expect(bump(0.9999)).toBeCloseTo(0, 6);
    expect(ring(0.9999)).toBeCloseTo(0, 6);
  });

  it("tells a face the track's time and the playlist's hour", () => {
    const p = phases({ elapsed: 125.25, hours: 6 });
    expect([p.minute, p.second, p.sf]).toEqual([2, 125, 0.25]);
    expect(p.h).toBe(0.5);
    expect(p.s).toBeCloseTo(5.25 / 60, 9);
  });
});

describe("the systems", () => {
  it("are the ones the gallery has a page for", () => {
    expect(SYSTEMS.map((system) => system.id)).toEqual([...SYSTEM_IDS]);
  });
});

for (const system of SYSTEMS) {
  describe(`${system.id}: the specs`, () => {
    const specs = SEEDS.map((seed) => system.generate(seed));

    it("are the same every time for the same seed", () => {
      for (const seed of SEEDS) expect(system.generate(seed)).toEqual(system.generate(seed));
    });

    it("are plain JSON, so that a kept one comes back as it went in", () => {
      for (const spec of specs) expect(JSON.parse(JSON.stringify(spec))).toEqual(spec);
    });

    it("say which system and seed they are, and what a person would call them", () => {
      for (const [i, spec] of specs.entries()) {
        expect(spec.system).toBe(system.id);
        expect(spec.seed).toBe(SEEDS[i]);
        expect(RUNGS).toContain(spec.juice);
        const traits = Object.entries(spec.traits);
        expect(traits.length).toBeGreaterThanOrEqual(2);
        for (const [, value] of traits) expect(typeof value).toBe("string");
      }
    });

    it("deal every rung of the ladder", () => {
      expect(new Set(specs.map((spec) => spec.juice)).size).toBe(RUNGS.length);
    });

    /**
     * The oatmeal test. Sixty bowls of it are all different and nobody could
     * tell two apart; what is wanted is faces a person would call different,
     * and their traits are the nearest thing to that a test can read.
     */
    it("are different in ways that have names", () => {
      const named = new Set(specs.map((spec) => JSON.stringify(spec.traits)));
      expect(named.size).toBeGreaterThanOrEqual(30);
    });
  });

  describe(`${system.id}: the faces`, () => {
    it("mount, run through a track on every rung, and come down", () => {
      for (const seed of SEEDS.slice(0, 40)) {
        const spec = system.generate(seed);
        for (const juice of RUNGS) {
          const face = mounted(system, withJuice(spec, juice));
          const where = `${system.id} seed ${seed} rung ${juice}`;
          for (const t of TIMES) {
            const html = face.at(t);
            // The classic generator faults: a length that came out as 0/0, a
            // lookup that fell off the end of its list.
            expect(html, `${where} at ${t}s`).not.toMatch(/NaN|undefined|Infinity/);
          }
          expect(face.handle.root.isConnected, where).toBe(true);
          face.down();
          expect(face.handle.root.isConnected, where).toBe(false);
        }
      }
    });

    it("are one <svg> with a viewBox, which is what outpaint measures", () => {
      for (const seed of SEEDS.slice(0, 20)) {
        const face = mounted(system, system.generate(seed));
        expect(face.handle.root.querySelector("svg[viewBox]"), `seed ${seed}`).not.toBeNull();
        face.down();
      }
    });

    it("draw no writing", () => {
      for (const seed of SEEDS.slice(0, 40)) {
        const face = mounted(system, withJuice(system.generate(seed), 4), 125.5);
        const root = face.handle.root;
        expect(root.querySelectorAll("text, tspan, textPath, foreignObject").length).toBe(0);
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          // A stylesheet is not writing.
          if (node.parentElement?.closest("style, title, desc")) continue;
          expect(node.nodeValue?.trim(), `seed ${seed}`).toBe("");
        }
        face.down();
      }
    });

    it("stay small enough for a dozen to run at once", () => {
      for (const seed of SEEDS.slice(0, 40)) {
        const face = mounted(system, withJuice(system.generate(seed), 4), 125.5);
        expect(face.handle.root.querySelectorAll("*").length, `seed ${seed}`).toBeLessThan(800);
        face.down();
      }
    });

    /**
     * The rule in ./motion.ts, as something that can fail: a frame depends on
     * the time it is for and on nothing that came before. Without it a paused
     * clock shows whatever it was caught in the middle of.
     */
    it("draw the same frame for the same time, whatever came before", () => {
      for (const seed of SEEDS.slice(0, 40)) {
        const spec = system.generate(seed);
        for (const juice of [0, 4] as Juice[]) {
          const face = mounted(system, withJuice(spec, juice));
          for (const t of [10.4, 59.95, 60.2]) {
            const first = face.at(t);
            face.at(3600.5);
            face.at(0);
            expect(face.at(t), `${system.id} seed ${seed} rung ${juice} at ${t}s`).toBe(first);
          }
          face.down();
        }
      }
    });

    it("show the seconds passing", () => {
      for (const seed of SEEDS.slice(0, 40)) {
        const face = mounted(system, system.generate(seed));
        expect(face.at(11), `${system.id} seed ${seed}`).not.toBe(face.at(10));
        face.down();
      }
    });

    /**
     * The ladder has to be a ladder. Looked for just after a beat, just before a
     * minute turns and just after, since that is where the effects are.
     */
    it("do more on the top rung than on the bottom one", () => {
      let differ = 0;
      for (const seed of SEEDS.slice(0, 40)) {
        const spec = system.generate(seed);
        const dry = mounted(system, withJuice(spec, 0));
        const showy = mounted(system, withJuice(spec, 4));
        if ([10.1, 59.9, 60.2].some((t) => dry.at(t) !== showy.at(t))) differ++;
        dry.down();
        showy.down();
      }
      expect(differ).toBeGreaterThanOrEqual(30);
    });
  });
}
