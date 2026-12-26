/**
 * Nothing leaves the box, at any time, on the top rung: every coordinate that is
 * written, with its stroke, under whatever it is transformed by. It has a file to
 * itself because it is the slow one, and files run side by side.
 */
import { describe, expect, it } from "vitest";
import { withJuice } from "../index.ts";
import mechanism, { PRESETS, type MechanismSpec } from "./index.ts";

const { generate, build } = mechanism;
const HOURS = (11 / 23) * 12;
const SPECS = [
  ...Array.from({ length: 300 }, (_, i) => generate(String(i + 1))),
  ...Object.values(PRESETS),
];

function mounted(spec: MechanismSpec) {
  const host = document.createElement("div");
  document.body.append(host);
  const handle = build(spec).mount(host, { elapsed: 0, hours: HOURS });
  return { root: handle.root, handle, down: () => (handle.destroy(), host.remove()) };
}

describe("the box", () => {
  it("has everything in it", () => {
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
