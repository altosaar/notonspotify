/**
 * Circles rolling round the inside of a rim, each touching it at its hand's
 * angle. The rim is R=44 and the circles halve from there: R/2 the hour, R/4 the
 * minute, R/8 the second. Twelve marks sit on the rim, as big as half a second
 * circle, over a gradient that darkens to #050506 at 62 units.
 *
 * So the halving goes on upward as doubling: rims at 2R, 4R and so on, each with
 * its twelve marks at the same angles and scaled with it, and every one still
 * holding the last at its centre. The gradient runs out to its last stop and
 * stays there.
 */
import { around, extender, polar, series, turns } from "../extend.ts";
import { el } from "../frame.ts";

const R = 44;
const FACE = { x: 0, y: 0, width: 100, height: 100 };

const rims = extender("osculated:rims", "rims, doubling", (sheet) => {
  const svg = sheet.svg("front");
  const ink = el(
    "radialGradient",
    { id: sheet.id("face"), gradientUnits: "userSpaceOnUse", cx: 50, cy: 46, r: 62 },
    el("stop", { offset: 0, "stop-color": "#141416" }),
    el("stop", { offset: 0.62, "stop-color": "#0d0d0f" }),
    el("stop", { offset: 1, "stop-color": "#050506" }),
  );
  svg.append(
    el("defs", {}, ink),
    el("path", {
      d: around(sheet.frame, FACE),
      fill: `url(#${sheet.id("face")})`,
      "fill-rule": "evenodd",
    }),
  );
  // Past the corners by a mark, so one whose rim has just left still shows.
  for (const r of series(2 * R, (r) => 2 * r, sheet.reach(50, 50) * 1.07)) {
    svg.append(
      el("circle", {
        cx: 50,
        cy: 50,
        r,
        fill: "none",
        stroke: "rgb(245 244 235 / 16%)",
        "stroke-width": 0.4,
      }),
    );
    for (let i = 0; i < 12; i++) {
      const [cx, cy] = polar(50, 50, r, turns(i / 12));
      const fill = `rgb(245 244 235 / ${i % 3 ? 16 : 34}%)`;
      svg.append(el("circle", { cx, cy, r: r / 16, fill }));
    }
  }
});

export default [rims];
