/**
 * What every procedural face has to be, whichever system grew it and whatever
 * its seed.
 *
 * Run over a lot of seeds on purpose. A generator's faults are in the faces
 * nobody has looked at: the one arc whose length divides by zero, the one seed
 * that draws its hand off the box. What a face looks like is for /procedural on
 * the dev server; this is what can be known without looking.
 */
import { describe, expect, it, vi } from "vitest";
import type { FaceHandle } from "../kit.ts";
import { SYSTEMS, withJuice } from "./index.ts";
import { SYSTEM_IDS } from "./names.ts";
import { ADVANCE, bump, ring, ringSpeed, stopToGo, strike } from "./motion.ts";
import { phases } from "./phases.ts";
import { rng } from "./seed.ts";
import type { Juice, Spec, System } from "./types.ts";

// Hundreds of faces are built and drawn in here. That is a second or three on a
// laptop, and a runner on GitHub is several times slower. This suite stands
// between a push to main and the deploy, so none of it is left to the default
// five seconds.
vi.setConfig({ testTimeout: 60_000 });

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

/**
 * What can be seen of a frame.
 *
 * A rung's effects bring elements of their own: a ring that is clear until the
 * beat, a group to shake the face by that is not shaking it, a gradient for a
 * glow that is out. They are in the document on a rung that has them and not
 * on one that does not, and while they show nothing they are not part of the
 * picture. So: drop what is not painted, open the groups that move nothing,
 * and drop the definitions nothing points at any longer.
 */
function seen(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  const svg = copy.querySelector("svg")!;
  const nought = (element: Element, name: string) =>
    element.hasAttribute(name) && Number(element.getAttribute(name)) === 0;
  const none = (element: Element, name: string) =>
    (element.getAttribute(name) ?? "none") === "none";

  for (const element of [...svg.querySelectorAll("*")]) {
    const unpainted =
      nought(element, "opacity") ||
      element.getAttribute("visibility") === "hidden" ||
      element.getAttribute("display") === "none" ||
      (nought(element, "stroke-opacity") && none(element, "fill")) ||
      (nought(element, "fill-opacity") && none(element, "stroke"));
    if (unpainted) element.remove();
  }

  /** translate(0 0), scale(1), rotate(0 …): a transform that moves nothing. */
  const still = (transform: string) =>
    [...transform.matchAll(/(\w+)\(([^)]*)\)/g)].every(([, name, inside]) => {
      const numbers = inside!
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      if (name === "translate") return numbers.every((n) => n === 0);
      if (name === "scale") return numbers.every((n) => n === 1);
      if (name === "rotate") return numbers[0] === 0;
      return false;
    });
  for (let again = true; again;) {
    again = false;
    for (const group of [...svg.querySelectorAll("g")]) {
      const names = group.getAttributeNames();
      const plain =
        names.length === 0 ||
        (names.length === 1 && names[0] === "transform" && still(group.getAttribute("transform")!));
      if (plain) {
        group.replaceWith(...group.childNodes);
        again = true;
      }
    }
  }

  const markup = () => svg.outerHTML;
  for (const defined of [...svg.querySelectorAll("defs > [id]")]) {
    if (!markup().includes(`#${defined.id})`)) defined.remove();
  }
  for (const defs of [...svg.querySelectorAll("defs")]) {
    if (defs.childElementCount === 0) defs.remove();
  }
  return markup().replace(/procedural-\d+-/g, "procedural-#-");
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

  /**
   * Carrying past the mark is one movement, not two. The tick has to hand its
   * speed to the overshoot, or the hand stops on the beat and is then knocked.
   */
  it("strikes the beat at the speed the overshoot leaves it at", () => {
    const tiny = 1e-5;
    for (const lead of [0.14, 0.2, 0.34]) {
      for (const amount of [0, 0.1, 0.36, 0.7, 1.2]) {
        const speed = ringSpeed(amount, 2, 0.55);
        // Rest until the lead, on the mark at the beat, and never back the way it came.
        expect(strike(0, lead, speed)).toBe(0);
        expect(strike(1 - lead - 0.01, lead, speed)).toBe(0);
        expect(strike(1, lead, speed)).toBeCloseTo(1, 9);
        let last = 0;
        for (let sf = 1 - lead; sf <= 1; sf += lead / 200) {
          const at = strike(sf, lead, speed);
          expect(at, `lead ${lead}, amount ${amount}, sf ${sf}`).toBeGreaterThanOrEqual(
            last - 1e-9,
          );
          last = at;
        }
        // The speed in, and the speed out.
        const arriving = (strike(1, lead, speed) - strike(1 - tiny, lead, speed)) / tiny;
        const leaving = (amount * ring(tiny, 2, 0.55)) / tiny;
        expect(arriving).toBeCloseTo(speed, 2);
        expect(leaving).toBeCloseTo(speed, 2);
      }
    }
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

    /**
     * The other half of that rule: on a whole second nothing is in the middle
     * of anything, so the rung cannot show. It is what somebody who asked for
     * less motion is given, and what a paused track mostly is. Juice is what
     * happens between the beats, and none of it is left standing on one.
     */
    it("are at rest on a whole second, where every rung draws the same frame", () => {
      for (const seed of SEEDS.slice(0, 40)) {
        const spec = system.generate(seed);
        const faces = RUNGS.map((juice) => mounted(system, withJuice(spec, juice)));
        for (const t of [0, 7, 59, 60, 61, 3600]) {
          const [dry, ...rest] = faces.map((face) => {
            face.at(t);
            return seen(face.handle.root);
          });
          rest.forEach((frame, i) =>
            expect(frame, `${system.id} seed ${seed} rung ${i + 1} at ${t}s`).toBe(dry),
          );
        }
        faces.forEach((face) => face.down());
      }
    });

    /**
     * The hour is where a track sits in the playlist, and it runs from nought
     * for the first track to just short of twelve for the last (see
     * `playlistHours` in ../../player.ts). Nought is where a fill is empty and a
     * count has nothing in it; and a face should not care if it is handed more.
     */
    it("take either end of the playlist, and a track that runs for hours", () => {
      for (const seed of SEEDS.slice(0, 30)) {
        const spec = withJuice(system.generate(seed), 4);
        const host = document.createElement("div");
        document.body.append(host);
        const handle = system.build(spec).mount(host, { elapsed: 0, hours: 0 });
        for (const hours of [0, 0.001, 6, 11.999, 12, 30]) {
          for (const elapsed of [0, 59.97, 60.02, 3599.99, 14_400.5]) {
            handle.update({ elapsed, hours });
            expect(
              host.innerHTML,
              `${system.id} seed ${seed} at ${elapsed}s, hour ${hours}`,
            ).not.toMatch(/NaN|undefined|Infinity/);
          }
        }
        handle.destroy();
        host.remove();
      }
    });

    /**
     * A seed is a string and nothing more is promised about it. The gallery
     * counts, but the plain thing to seed a track's face with is the track's
     * own address.
     */
    it("grow a face from any string at all", () => {
      const odd = [
        "",
        " ",
        "0",
        "-1",
        "https://example.com/watch?v=abc&t=12#top",
        "ünïcödé ✳︎ 時計",
        "like:nothing-of-the-kind",
        "x".repeat(4000),
      ];
      for (const seed of odd) {
        const spec = system.generate(seed);
        expect(spec.seed).toBe(seed);
        expect(system.generate(seed)).toEqual(spec);
        const face = mounted(system, JSON.parse(JSON.stringify(spec)) as Spec);
        for (const t of [0, 10.3, 59.97, 60.02]) {
          expect(face.at(t), `${system.id} seed ${JSON.stringify(seed.slice(0, 40))}`).not.toMatch(
            /NaN|undefined|Infinity/,
          );
        }
        face.down();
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
