/**
 * The arithmetic, and the promise that is easiest to break: on a whole second
 * every rung draws the same frame. That nothing leaves the box is ./box.test.ts.
 */
import { describe, expect, it, vi } from "vitest";
import { withJuice } from "../index.ts";
import { el } from "../mount.ts";
import { ranked } from "../skin.ts";
import type { Juice } from "../types.ts";
import { hop, roll, slider, swing, volley } from "./drivers.ts";
import mechanism, { PRESETS, type MechanismSpec } from "./index.ts";
import { across, ground } from "./machines/bouncers.ts";
import { framing, joints } from "./machines/chain.ts";
import { penAt } from "./machines/recorder.ts";
import { rolled } from "./machines/rollers.ts";
import { amount, rail, teller } from "./now.ts";
import { MARGIN } from "./spec.ts";
import type { Bouncers, Chain, Machine, Recorder, Rollers } from "./spec.ts";
import { TEMPLATES, templateOf } from "./templates.ts";

// Hundreds of faces are built and drawn in here. That is a second or three on a
// laptop, and a runner on GitHub is several times slower. This suite stands
// between a push to main and the deploy, so none of it is left to the default
// five seconds.
vi.setConfig({ testTimeout: 60_000 });

const { generate, build } = mechanism;
const SEEDS = Array.from({ length: 300 }, (_, i) => String(i + 1));
const SPECS = [...SEEDS.map(generate), ...Object.values(PRESETS)];
const HOURS = (11 / 23) * 12;

const ofKind = <K extends Machine["kind"]>(kind: K) =>
  SPECS.map((spec) => spec.machine).filter((m) => m.kind === kind) as Extract<
    Machine,
    { kind: K }
  >[];

function mounted(spec: MechanismSpec) {
  const host = document.createElement("div");
  document.body.append(host);
  const handle = build(spec).mount(host, { elapsed: 0, hours: HOURS });
  return { root: handle.root, handle, down: () => (handle.destroy(), host.remove()) };
}

describe("the drivers", () => {
  it("have a pendulum at the end of its swing on the beat, on alternate sides", () => {
    for (const harmonic of [true, false]) {
      expect(swing(4, 0, harmonic)).toBeCloseTo(1);
      expect(swing(5, 0, harmonic)).toBeCloseTo(-1);
      expect(swing(4, 1, harmonic)).toBeCloseTo(swing(5, 0, harmonic));
      expect(swing(4, 0.5, harmonic)).toBeCloseTo(0);
    }
  });

  it("have a ball on the floor on the beat, or at the floor and the ceiling by turns", () => {
    for (const gravity of [true, false]) {
      expect([hop(0, gravity), hop(0.5, gravity), hop(1, gravity)]).toEqual([0, 1, 0]);
      expect([volley(2, 0, gravity), volley(2, 1, gravity)]).toEqual([0, 1]);
      expect([volley(3, 0, gravity), volley(3, 1, gravity)]).toEqual([1, 0]);
    }
  });

  it("roll without slipping: three turns back in a rim four times the size", () => {
    expect(roll(4, 1)).toEqual({ orbit: 3, spin: -3 });
    expect(roll(4, 1, true)).toEqual({ orbit: 5, spin: 5 });
  });

  it("push a slider as far as the rod and the crank reach, and no nearer than they differ", () => {
    expect(slider(0, 2, 7)).toBeCloseTo(9);
    expect(slider(Math.PI, 2, 7)).toBeCloseTo(5);
  });
});

describe("the machines", () => {
  it("are all dealt", () => {
    const kinds = new Set(SPECS.map((spec) => spec.machine.kind));
    expect([...kinds].sort()).toEqual(Object.keys(TEMPLATES).sort());
  });

  it("have a disc's mark back where it started after a lap", () => {
    for (const machine of ofKind("rollers") as Rollers[]) {
      const [a, b] = [0, 1].map((t) => rolled(machine, { h: t, m: t, s: t }));
      // A nested disc's mark is a line right across it, which half a turn also closes.
      const closes = machine.track === "nested" ? Math.PI : 2 * Math.PI;
      a!.forEach((disc, i) => {
        const turns = (b![i]!.mark - disc.mark) / closes;
        expect(Math.abs(turns - Math.round(turns)), JSON.stringify(machine)).toBeLessThan(2e-3);
      });
    }
  });

  it("have a pen that ends the minute where it began it", () => {
    for (const machine of ofKind("recorder") as Recorder[]) {
      const [a, b] = [penAt(machine, 0).pen, penAt(machine, 1).pen];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(1e-6);
    }
  });

  it("fit a chain to the box however its slow arms lie", () => {
    for (const machine of ofKind("chain").filter((m) => m.framed) as Chain[]) {
      for (let i = 0; i < 40; i++) {
        const now = { h: i / 40, m: (i * 7) / 40, s: (i * 3) / 40 };
        expect(framing(machine, now).scale).toBeGreaterThan(0);
        for (const [x, y] of joints(machine, now).points)
          expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(78.01);
      }
    }
  });

  it("land a ball on the floor it is over, clear of the step it came down", () => {
    const half: [number, number] = [104, 79];
    for (const machine of ofKind("bouncers").filter((m) => m.floor === "stairs") as Bouncers[]) {
      for (let n = 0; n < 60; n++) {
        const x = across(machine, half, 2, n / 60);
        const left = ground(machine, half, 2, x - machine.radii[2]).floor;
        expect(left, `step ${n}`).toBeCloseTo(ground(machine, half, 2, x).floor);
      }
    }
  });

  it("have what must go back to the start there as the minute turns", () => {
    const spec = generate("1");
    for (const juice of [0, 1] as Juice[]) {
      const tell = teller(withJuice(spec, juice));
      expect(rail(tell(60, 0))).toBe(0);
      expect(rail(tell(59, 0))).toBeCloseTo(59 / 60);
      expect(rail(tell(59.9999, 0))).toBeCloseTo(juice === 0 ? 1 : 0, 3);
    }
  });
});

describe("the presets", () => {
  it("are given back by name, and survive JSON", () => {
    expect(Object.keys(PRESETS)).toHaveLength(7);
    for (const [name, spec] of Object.entries(PRESETS)) {
      expect(generate(`like:${name}`)).toEqual(spec);
      expect(JSON.parse(JSON.stringify(spec))).toEqual(spec);
    }
  });
});

/** Everything that can be seen of a frame: what is at no opacity is not there. */
function visible(root: HTMLElement): string {
  const copy = root.cloneNode(true) as HTMLElement;
  for (const hidden of copy.querySelectorAll('[opacity="0"]')) hidden.remove();
  return copy.innerHTML.replace(/procedural-\d+-/g, "");
}

describe("the frames", () => {
  const sampled = SPECS.filter((_, i) => i % 3 === 0 || i >= SEEDS.length);
  it.each(Object.keys(TEMPLATES))(
    "are the same on every rung on a whole second: %s",
    (kind) => {
      const specs = sampled.filter((spec) => spec.machine.kind === kind);
      expect(specs.length).toBeGreaterThan(0);
      for (const spec of specs) {
        const faces = ([0, 1, 2, 3, 4] as Juice[]).map((juice) => mounted(withJuice(spec, juice)));
        for (const t of [0, 1, 10, 59, 60, 61, 119, 120, 754]) {
          const frames = faces.map(({ handle, root }) => {
            handle.update({ elapsed: t, hours: HOURS });
            return visible(root);
          });
          for (const [i, frame] of frames.entries())
            expect(frame, `seed ${spec.seed} rung ${i} at ${t}s`).toBe(frames[0]);
        }
        for (const face of faces) face.down();
      }
    },
    30_000,
  );

  it("tell every rank, and do not only keep time to it", () => {
    for (const spec of SPECS.filter((_, i) => i % 4 === 0 || i >= SEEDS.length)) {
      const face = mounted(withJuice(spec, 0));
      const at = (elapsed: number, hours: number) => {
        face.handle.update({ elapsed, hours });
        return visible(face.root);
      };
      const all = (n: number, frame: (i: number) => string) =>
        expect(new Set(Array.from({ length: n }, (_, i) => frame(i))).size, spec.seed);
      // Swiss railway time waits at the top for the last second and a half.
      all(60, (i) => at(i, HOURS)).toBeGreaterThanOrEqual(59);
      all(60, (i) => at(i * 60 + 10, HOURS)).toBe(60);
      all(24, (i) => at(10, i / 2)).toBe(24);
      face.down();
    }
  });

  it("do not jump into a beat: just before one looks like the beat, with mass", () => {
    // Rungs 1 and up. The pen's line, the strips and the dry jumps are not bodies.
    for (const spec of SPECS) {
      const face = mounted(withJuice(spec, 4));
      const bodies = (t: number) => {
        face.handle.update({ elapsed: t, hours: HOURS });
        return [...face.root.querySelectorAll("circle, ellipse")]
          .filter((c) => c.getAttribute("opacity") !== "0" && !c.closest("defs"))
          .filter((c) => Number(c.getAttribute("opacity") ?? 1) > 0.3)
          .map((c) => [Number(c.getAttribute("cx")), Number(c.getAttribute("cy"))]);
      };
      if (spec.machine.kind === "bouncers" && spec.machine.prints) {
        face.down();
        continue;
      }
      for (const beat of [11, 60]) {
        const [a, b] = [bodies(beat - 0.0005), bodies(beat)];
        a.forEach(([x, y], i) => {
          const [p, q] = b[i]!;
          const gap = Math.hypot(x! - p!, y! - q!);
          expect(gap, `seed ${spec.seed} at ${beat}s, circle ${i}`).toBeLessThan(1);
        });
      }
      face.down();
    }
  });
});

/**
 * How much of a colour is on show: the length of every line in it and the size of
 * every dot, by how opaque they are. A dash is only as long as it is drawn.
 */
function ink(root: HTMLElement, colour: string): number {
  let total = 0;
  for (const e of root.querySelectorAll("path, circle")) {
    const n = (name: string, or = 0) => Number(e.getAttribute(name) ?? or);
    if (e.tagName === "circle") {
      if (e.getAttribute("fill") === colour) total += n("r") * n("opacity", 1);
      continue;
    }
    if (e.getAttribute("stroke") !== colour) continue;
    const dash = e.getAttribute("stroke-dasharray")?.split(" ").map(Number);
    let long = 0;
    let [x, y] = [0, 0];
    for (const [, op, a, b] of e.getAttribute("d")!.matchAll(/([ML])(-?[\d.]+) (-?[\d.]+)/g)) {
      const [p, q] = [Number(a), Number(b)];
      if (op === "L") long += Math.hypot(p - x, q - y);
      [x, y] = [p, q];
    }
    total += (dash ? dash[2]! : long) * n("opacity", 1);
  }
  return total;
}

/** What a face keeps of the minute has to be let go of by the time it turns, and
 *  not at the moment it does. */
describe("the record of a minute", () => {
  const lost = (spec: MechanismSpec, juice: Juice) => {
    const face = mounted(withJuice(spec, juice));
    const at = (elapsed: number) => {
      face.handle.update({ elapsed, hours: HOURS });
      return ink(face.root, spec.palette.second);
    };
    // The second minute's turn too: by then there is a last minute behind it.
    const most = Math.max(...[60, 120].map((t) => Math.abs(at(t - 0.004) - at(t))));
    face.down();
    return most;
  };
  const keeps = (spec: MechanismSpec) =>
    spec.machine.kind === "recorder" || (spec.machine.kind === "bouncers" && spec.machine.prints);

  it("does not go out all at once, on any rung with mass", () => {
    for (const spec of SPECS)
      for (const juice of [1, 2, 3, 4] as Juice[])
        expect(lost(spec, juice), `seed ${spec.seed} rung ${juice}`).toBeLessThan(6);
  }, 30_000);

  it("does on the dry one, which is how it is known that this can tell", () => {
    for (const spec of SPECS.filter(keeps))
      expect(lost(spec, 0), `seed ${spec.seed}`).toBeGreaterThan(25);
  }, 30_000);
});

/** Carrying past the mark is one movement: a hand that lands at no speed and then
 *  leaves at full speed has stopped and been knocked. */
describe("a tick that settles", () => {
  const TINY = 1e-5;
  const ticking = SPECS.filter((spec) => spec.gait === "tick");
  const settling = ticking.filter((spec) => spec.effects.some((e) => e.kind === "settle"));

  /** An ordinary beat, a late one, the minute's turn, and clumsy ones if it has them. */
  const beats = (spec: MechanismSpec) => {
    const tell = teller(spec);
    const rare = Array.from({ length: 180 }, (_, i) => i + 1).filter((t) => tell(t, HOURS).rare);
    return [10, 57, 59, 60, 120, ...rare];
  };

  it("goes through the beat at one speed, in the number and in the body that is drawn", () => {
    expect(settling.length).toBeGreaterThan(20);
    let clumsy = 0;
    for (const dealt of settling)
      for (const juice of [2, 3, 4] as Juice[]) {
        const spec = withJuice(dealt, juice);
        const tell = teller(spec);
        const { body } = templateOf(spec.machine.kind).draw(spec.machine, {
          spec,
          palette: spec.palette,
          stroke: ranked(spec.stroke.base, spec.stroke.ratio),
          on: (kind) => amount(spec, kind),
          id: (name) => name,
          back: el("g"),
          front: el("g"),
          half: [spec.box[0] / 2 - MARGIN, spec.box[1] / 2 - MARGIN],
        });
        const all = beats(spec);
        clumsy += all.length - 5;
        for (const beat of all) {
          const where = `seed ${spec.seed} rung ${juice} at ${beat}s`;
          const [before, on, after] = [-TINY, 0, TINY].map((d) => tell(beat + d, HOURS));
          // One lap a minute: what is under a mark is a step short of the next.
          const lap = (from: number, to: number) => to - from - Math.round(to - from);
          const [came, went] = [lap(before!.s, on!.s), lap(on!.s, after!.s)];
          expect(came, where).toBeGreaterThan(0);
          expect(went / came, where).toBeGreaterThan(0.8);
          expect(went / came, where).toBeLessThan(1.2);

          const [a, b, c] = [before!, on!, after!].map((now) => body(now).at);
          const [into, out] = [
            [b![0] - a![0], b![1] - a![1]],
            [c![0] - b![0], c![1] - b![1]],
          ];
          const speed = Math.hypot(into[0]!, into[1]!);
          // A window's camera follows its hand, so the hand stays where it is.
          if (speed / TINY < 0.5) continue;
          const off = Math.hypot(out[0]! - into[0]!, out[1]! - into[1]!);
          expect(off / speed, `${where}, drawn`).toBeLessThan(0.2);
        }
      }
    expect(clumsy).toBeGreaterThan(0);
  });

  it("still lands softly on the eased rung, or if it has no settle", () => {
    const soft = [
      ...ticking.map((spec) => withJuice(spec, 1)),
      ...ticking.filter((spec) => !settling.includes(spec)).map((spec) => withJuice(spec, 4)),
    ];
    for (const spec of soft) {
      const tell = teller(spec);
      // In steps a second, where one that strikes is going at about eight.
      const landing = (tell(10, HOURS).along - tell(10 - TINY, HOURS).along) * 60;
      expect(landing / TINY, `seed ${spec.seed} rung ${spec.juice}`).toBeLessThan(0.05);
    }
  });
});
