import { describe, expect, it } from "vitest";
import { frameFrom } from "./frame.ts";

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe("the stage in a face's units", () => {
  const stage = rect(0, 48, 2520, 949);
  const seed = rect(980, 72, 560, 925);

  it("puts the viewBox where a letterboxed <svg> really draws it", () => {
    // A square viewBox in a tall box: as wide as the box, centred down it.
    const frame = frameFrom(stage, seed, seed, rect(0, 0, 100, 100))!;
    expect(frame.scale).toBeCloseTo(5.6);
    // Unit (0, 0) is at the box's left edge, 182.5px below its top.
    expect(frame.x).toBeCloseTo(-980 / 5.6);
    expect(frame.y).toBeCloseTo((48 - 254.5) / 5.6);
    expect(frame.width).toBeCloseTo(2520 / 5.6);
    expect(frame.seed.x).toBeCloseTo(0);
    expect(frame.seed.y).toBeCloseTo(-182.5 / 5.6);
  });

  it("allows for an <svg> smaller than its box", () => {
    const dial = rect(1050, 324.5, 420, 420);
    const frame = frameFrom(stage, seed, dial, rect(0, 0, 200, 200))!;
    expect(frame.scale).toBeCloseTo(2.1);
    expect(frame.x + 1050 / 2.1).toBeCloseTo(0);
    expect(frame.seed.width).toBeCloseTo(560 / 2.1);
  });

  it("allows for a viewBox that doesn't start at nought", () => {
    const frame = frameFrom(stage, seed, rect(1110, 384.5, 300, 300), rect(-60, -60, 120, 120))!;
    // The middle of the drawing is the middle of the <svg>.
    expect((1260 - stage.x) / frame.scale + frame.x).toBeCloseTo(0);
    expect((534.5 - stage.y) / frame.scale + frame.y).toBeCloseTo(0);
  });

  it("follows preserveAspectRatio", () => {
    const units = rect(0, 0, 100, 100);
    const top = frameFrom(stage, seed, seed, units, "xMinYMin meet")!;
    expect(top.seed.y).toBeCloseTo(0);
    const slice = frameFrom(stage, seed, seed, units, "xMidYMid slice")!;
    expect(slice.scale).toBeCloseTo(9.25);
    expect(slice.seed.y).toBeCloseTo(0);
  });

  it("has nothing to say about what hasn't been laid out", () => {
    expect(frameFrom(rect(0, 0, 0, 0), seed, seed, rect(0, 0, 100, 100))).toBe(null);
    expect(frameFrom(stage, seed, rect(0, 0, 0, 0), rect(0, 0, 100, 100))).toBe(null);
  });
});
