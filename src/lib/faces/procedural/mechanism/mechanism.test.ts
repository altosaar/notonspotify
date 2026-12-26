/**
 * The arithmetic, and the two promises that are easiest to break: nothing leaves
 * the box, and on a whole second every rung draws the same frame.
 */
import { describe, expect, it } from "vitest";
import { withJuice } from "../index.ts";
import type { Juice } from "../types.ts";
import { hop, roll, slider, swing, volley } from "./drivers.ts";
import mechanism, { PRESETS, type MechanismSpec } from "./index.ts";
import { across, ground } from "./machines/bouncers.ts";
import { framing, joints } from "./machines/chain.ts";
import { penAt } from "./machines/recorder.ts";
import { rolled } from "./machines/rollers.ts";
import { rail, teller } from "./now.ts";
import type { Bouncers, Chain, Machine, Recorder, Rollers } from "./spec.ts";
import { TEMPLATES } from "./templates.ts";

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
  it("are the same on every rung on a whole second, minutes' turns included", () => {
    for (const spec of SPECS.filter((_, i) => i % 3 === 0 || i >= SEEDS.length)) {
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

  it("have nothing outside the box, at any time, on the top rung", () => {
    const times = [0, 10, 10.04, 10.1, 10.2, 10.5, 10.93, 33.3, 58.4, 59.1, 59.35, 59.7, 59.97];
    times.push(60.05, 60.12, 60.2, 60.35, 60.5, 60.75, 1711.1, 2520.45, 3599.6, 3600.2);
    for (const spec of SPECS) {
      const face = mounted(withJuice(spec, 4));
      for (const hours of [HOURS, 0.4, 3.1, 8.2, 11.9])
        for (const t of times) {
          face.handle.update({ elapsed: t, hours });
          const over = outside(face.root, spec.box);
          expect(over, `seed ${spec.seed} (${spec.machine.kind}) at ${t}s, hour ${hours}`).toBe("");
        }
      face.down();
    }
  }, 60_000);
});

type Matrix = [number, number, number, number, number, number];

/** The first thing drawn past the edge, or "". What is clipped is not drawn. */
function outside(root: HTMLElement, [w, h]: [number, number]): string {
  let found = "";
  const n = (e: Element, name: string) => Number(e.getAttribute(name) ?? 0);
  const walk = (e: Element, [a, b, c, d, x, y]: Matrix) => {
    if (found || e.getAttribute("opacity") === "0") return;
    if (e.tagName === "defs" || e.hasAttribute("clip-path")) return;
    let at: Matrix = [a, b, c, d, x, y];
    for (const [, kind, list] of (e.getAttribute("transform") ?? "").matchAll(
      /(\w+)\(([^)]*)\)/g,
    )) {
      const v = list!.split(/[ ,]+/).map(Number);
      const r = (v[0]! * Math.PI) / 180;
      const by: Matrix =
        kind === "translate"
          ? [1, 0, 0, 1, v[0]!, v[1]!]
          : kind === "scale"
            ? [v[0]!, 0, 0, v[0]!, 0, 0]
            : [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
      at = times(at, by);
    }
    const stroke = e.getAttribute("stroke") ? n(e, "stroke-width") / 2 : 0;
    const points: [number, number, number, number][] = [];
    if (e.tagName === "circle") points.push([n(e, "cx"), n(e, "cy"), n(e, "r"), n(e, "r")]);
    if (e.tagName === "ellipse") points.push([n(e, "cx"), n(e, "cy"), n(e, "rx"), n(e, "ry")]);
    if (e.tagName === "line")
      points.push([n(e, "x1"), n(e, "y1"), 0, 0], [n(e, "x2"), n(e, "y2"), 0, 0]);
    if (e.tagName === "rect") {
      const [rx, ry] = [n(e, "width") / 2, n(e, "height") / 2];
      const spread = at[1] ? Math.hypot(rx, ry) : 0;
      points.push([n(e, "x") + rx, n(e, "y") + ry, spread || rx, spread || ry]);
    }
    if (e.tagName === "path") {
      let [px, py] = [0, 0];
      for (const [, op, list] of (e.getAttribute("d") ?? "").matchAll(/([A-Zh])([^A-Zh]*)/g)) {
        const v = (list!.match(/-?[\d.]+/g) ?? []).map(Number);
        if (op === "H") px = v[0]!;
        else if (op === "V") py = v[0]!;
        else if (op === "A") [px, py] = [v[5]!, v[6]!];
        else if (op === "h") px += v[0]!;
        else if (op !== "Z") {
          // A curve's handle is drawn half way to, at the most.
          if (op === "Q")
            points.push([(px + 2 * v[0]! + v[2]!) / 4, (py + 2 * v[1]! + v[3]!) / 4, 0, 0]);
          [px, py] = [v[v.length - 2]!, v[v.length - 1]!];
        }
        points.push([px, py, 0, 0]);
      }
    }
    for (const [px, py, rx, ry] of points) {
      const X = Math.abs(at[0] * px + at[2] * py + at[4]) + rx + stroke;
      const Y = Math.abs(at[1] * px + at[3] * py + at[5]) + ry + stroke;
      if (X > w / 2 + 0.01 || Y > h / 2 + 0.01)
        found ||= `${X.toFixed(1)},${Y.toFixed(1)} ${e.outerHTML.slice(0, 160)}`;
    }
    for (const child of e.children) walk(child, at);
  };
  walk(root.querySelector("svg")!, [1, 0, 0, 1, 0, 0]);
  return found;
}

const times = (m: Matrix, k: Matrix): Matrix => [
  m[0] * k[0] + m[2] * k[1],
  m[1] * k[0] + m[3] * k[1],
  m[0] * k[2] + m[2] * k[3],
  m[1] * k[2] + m[3] * k[3],
  m[0] * k[4] + m[2] * k[5] + m[4],
  m[1] * k[4] + m[3] * k[5] + m[5],
];
