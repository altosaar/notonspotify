import { describe, expect, it } from "vitest";
import { curveOf, fitted, inradius, inset, type Path } from "./path.ts";

const circle: Path = { shape: "circle", x: 100, y: 100, r: 80 };
const square: Path = {
  shape: "polygon",
  x: 0,
  y: 0,
  r: Math.SQRT2 * 10,
  sides: 4,
  corner: 0,
  flat: true,
};
const every: Path[] = [
  circle,
  square,
  { ...square, flat: false, corner: 3 },
  { shape: "polygon", x: 5, y: 5, r: 50, sides: 3, corner: 8, flat: false },
  { shape: "polygon", x: 5, y: 5, r: 50, sides: 7, corner: 8, flat: true },
  { shape: "squircle", x: 0, y: 0, r: 40, n: 4 },
  { shape: "stadium", x: 110, y: 75, w: 196, h: 126, corner: 45 },
  { shape: "arc", x: 0, y: 0, r: 30, sweep: 240 },
  { shape: "segment", x1: 0, y1: 0, x2: 30, y2: 40 },
];

const near = (point: { x: number; y: number }, x: number, y: number, places = 3) => {
  expect(point.x).toBeCloseTo(x, places);
  expect(point.y).toBeCloseTo(y, places);
};

describe("a path", () => {
  it("round a circle starts at twelve and runs clockwise", () => {
    const { at, length } = curveOf(circle);
    near(at(0), 100, 20);
    near(at(0.25), 180, 100);
    near(at(0.5), 100, 180);
    near(at(0.75), 20, 100);
    near(at(1.25), 180, 100);
    near(at(-0.25), 20, 100);
    expect(at(0).angle).toBeCloseTo(0, 9);
    expect(length).toBeCloseTo(2 * Math.PI * 80, 6);
  });

  it("is as long as its perimeter", () => {
    expect(curveOf(square).length).toBeCloseTo(80, 6);
    // Rounding a corner of a square swaps two radii of straight for a quarter turn.
    const rounded = curveOf({ ...square, corner: 3 });
    expect(rounded.length).toBeCloseTo(80 - 4 * (6 - (Math.PI / 2) * 3), 6);
    const oval = curveOf({ shape: "stadium", x: 0, y: 0, w: 60, h: 20, corner: 10 });
    expect(oval.length).toBeCloseTo(80 + 20 * Math.PI, 6);
    expect(curveOf({ shape: "arc", x: 0, y: 0, r: 30, sweep: 180 }).length).toBeCloseTo(
      30 * Math.PI,
      6,
    );
  });

  it("starts at the top, on a side or on a vertex", () => {
    near(curveOf(square).at(0), 0, -10);
    near(curveOf({ ...square, flat: false }).at(0), 0, -Math.SQRT2 * 10);
    near(curveOf(square).at(0.25), 10, 0);
    near(curveOf({ shape: "stadium", x: 110, y: 75, w: 196, h: 126, corner: 45 }).at(0), 110, 12);
  });

  it("goes at one speed, and has no gaps in it", () => {
    for (const path of every) {
      const curve = curveOf(path);
      const steps = 2000;
      for (let i = 0; i < steps; i++) {
        const a = curve.at(i / steps);
        const b = curve.at(Math.min((i + 1) / steps, 1 - 1e-9));
        const gone = Math.hypot(b.x - a.x, b.y - a.y);
        expect(gone, path.shape).toBeLessThanOrEqual(curve.length / steps + 1e-6);
      }
    }
  });

  it("runs backwards, from elsewhere, and in part", () => {
    near(curveOf({ ...circle, reverse: true }).at(0.25), 20, 100);
    near(curveOf({ ...circle, begin: 0.25 }).at(0), 180, 100);
    const third = curveOf({ ...circle, span: [0.25, 0.5] });
    expect(third.closed).toBe(false);
    near(third.at(0), 180, 100);
    near(third.at(1), 100, 180);
    near(third.at(7), 100, 180);
  });

  it("insets by the same distance on every side", () => {
    for (const path of every) {
      if (path.shape === "segment") continue;
      expect(inradius(path) - inradius(inset(path, 4)), path.shape).toBeCloseTo(4, 6);
    }
  });

  it("fits a box and is centred in it", () => {
    for (const path of every) {
      if (path.shape === "segment") continue;
      const box = curveOf(fitted(path, 300, 200, 15)).bounds();
      expect(box.x0 + box.x1, path.shape).toBeCloseTo(300, 0);
      expect(box.y0 + box.y1, path.shape).toBeCloseTo(200, 0);
      expect(Math.min(box.x0, box.y0), path.shape).toBeCloseTo(15, 0);
    }
  });
});
