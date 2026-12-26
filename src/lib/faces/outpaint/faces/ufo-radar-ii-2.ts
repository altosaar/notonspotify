/**
 * A radar scope. Range rings at 38, 60 and 82, so one every 22 units, inside a
 * bezel at 98 to 100; a bearing line every 30 degrees, the four cardinal ones
 * drawn twice; and a beam going round once a minute, fading over the 18 degrees
 * ahead of it. The scope is a round window onto a sky that has no edge.
 *
 * So range goes on: rings every 22 units out from the bezel, bearings to the
 * edge of the stage, and the beam with them (`rings+sweep`) or left inside the
 * scope (`rings`). The glow has already faded to the background at the bezel, so
 * there is none to continue. The red contact stays the scope's own: its path
 * starts and ends just past the edge, and its label is writing.
 */
import type { ClockTime } from "../../clocksdev/time.ts";
import { around, extender, polar, series, turns, type Sheet } from "../extend.ts";
import { el } from "../frame.ts";

/** Where the face's wedge ends: its arc runs from (100, 2) to (129, 10). */
const SPREAD = (Math.atan2(29, 90) * 180) / Math.PI;

/** The readout's box hangs out past the bezel, over everything, so the
 *  continuation goes round it. In pixels, for the use of either kind of sheet. */
function clear({ frame, px }: Sheet): string {
  const [x, y] = px(5.7, 181.7);
  const [width, height] = [60.6 * frame.scale, 12.6 * frame.scale];
  const whole = {
    x: 0,
    y: 0,
    width: frame.width * frame.scale,
    height: frame.height * frame.scale,
  };
  return `path(evenodd, "${around(whole, { x, y, width, height })}")`;
}

function range(sheet: Sheet) {
  sheet.div("back").style.background = "#000800";
  const svg = sheet.svg("front");
  svg.style.clipPath = clear(sheet);
  const far = sheet.reach(100, 100);
  for (const r of series(122, (r) => r + 22, far)) {
    svg.append(
      el("circle", { cx: 100, cy: 100, r, fill: "none", stroke: "#1c4a26", "stroke-width": 0.7 }),
    );
  }
  const bearing = (i: number, from: number) =>
    `M${polar(100, 100, from, turns(i / 12))}L${polar(100, 100, far, turns(i / 12))}`;
  svg.append(
    el("path", {
      d: Array.from({ length: 12 }, (_, i) => bearing(i, 100)).join(""),
      stroke: "#12321a",
      "stroke-width": 0.6,
    }),
    el("path", {
      d: [0, 3, 6, 9].map((i) => bearing(i, 98)).join(""),
      stroke: "#1c4a26",
      "stroke-width": 0.5,
    }),
  );
  return { svg, far };
}

const rings = extender("ufo-radar-ii-2:rings", "range and bearings", (sheet) => {
  range(sheet);
});

const sweep = extender("ufo-radar-ii-2:rings+sweep", "range, bearings, beam", (sheet) => {
  const { svg, far } = range(sheet);
  // A fade round an angle is the one thing SVG has no gradient for. It is laid out
  // pointing up and turned as a whole, which is all that then changes.
  const { scale } = sheet.frame;
  const [x, y] = sheet.px(100, 100);
  const over = sheet.div("front");
  over.style.clipPath = clear(sheet);
  const wedge = document.createElement("div");
  over.append(wedge);
  const size = far * scale;
  // Starts on the arc the face's ends on, which isn't quite the bezel's: it is
  // struck from somewhere else and falls short of it at the faint side.
  const at = (dx: number, dy: number) => `${size + dx * scale} ${size + dy * scale}`;
  const r = 98 * scale;
  Object.assign(wedge.style, {
    position: "absolute",
    left: `${x - size}px`,
    top: `${y - size}px`,
    width: `${2 * size}px`,
    height: `${2 * size}px`,
    background: `conic-gradient(rgb(60 255 122 / 60%), rgb(60 255 122 / 0%) ${SPREAD}deg, transparent 0)`,
    clipPath: `path("M${at(0, -98)}A${r} ${r} 0 0 1 ${at(29, -90)}L${at(29 * 99, -90 * 99)}L${at(0, -9000)}z")`,
  });
  const beam = el("line", {
    x1: 100,
    y1: 2,
    x2: 100,
    y2: 100 - far,
    stroke: "#8dffb0",
    "stroke-width": 1,
  });
  const glow = el("g", {}, beam);
  glow.style.filter = "drop-shadow(0 0 3px #3cff7a)";
  svg.append(glow);
  return (time: ClockTime) => {
    const angle = (time.second + time.millisecond / 1000) * 6;
    beam.setAttribute("transform", `rotate(${angle} 100 100)`);
    wedge.style.transform = `rotate(${angle}deg)`;
  };
});

export default [sweep, rings];
