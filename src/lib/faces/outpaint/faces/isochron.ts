/**
 * Three dots, hour, minute and second, riding one ring of r=84 and joined into a
 * triangle, on a dial of r=98. Everything it says is in the triangle: where its
 * corners are and how its sides lean.
 *
 * So the sides run on, as the secants of the ring they are (`secants`), and swing
 * with it; or the dial does, each outline standing to the last as the dial does
 * to the ring the dots ride (`rings`).
 */
import type { ClockTime } from "../../clocksdev/time.ts";
import { extender, polar, series, turns, type Sheet } from "../extend.ts";
import { el, set } from "../frame.ts";

const RING = 84;
const DIAL = 98;

const paper = (sheet: Sheet) => {
  sheet.div("back").style.background = "#101418";
  return sheet.svg("front");
};

const secants = extender("isochron:secants", "sides run on", (sheet) => {
  const svg = paper(sheet);
  const { x, y, width, height } = sheet.frame;
  const all = { x, y, width, height };
  // The dots are over the sides in the face and would be under them here.
  const dots = [7, 5, 3.5].map((r) => el("circle", { r, fill: "#000" }));
  const mask = el(
    "mask",
    { id: sheet.id("dots"), maskUnits: "userSpaceOnUse", ...all },
    el("rect", { ...all, fill: "#fff" }),
    ...dots,
  );
  const sides = el("path", { fill: "none", stroke: "#8fa0b0", "stroke-width": 1 });
  svg.append(mask, el("g", { mask: `url(#${sheet.id("dots")})` }, sides));

  // The face moves once a second and lets a transition carry it. The same one
  // here, or these would arrive before the triangle they belong to.
  for (const dot of dots) dot.style.transition = "cx 1s linear, cy 1s linear";
  sides.style.transition = "d 1s linear";

  let drawn = "";
  return (time: ClockTime) => {
    const s = time.second;
    const m = time.minute + s / 60;
    const h = (time.hour % 12) + m / 60;
    const corners = [h / 12, m / 60, s / 60].map((f) => polar(100, 100, RING, turns(f)));
    // A fixed multiple of the side, not a fixed length. Then the far end is a
    // linear function of the corners, and stays in line with them halfway
    // through a transition as well as at the ends of it.
    let d = "";
    for (let i = 0; i < 3; i++) {
      const [a, b] = [corners[i]!, corners[(i + 1) % 3]!];
      const [dx, dy] = [(b[0] - a[0]) * 100, (b[1] - a[1]) * 100];
      d += `M ${b[0]} ${b[1]} L ${b[0] + dx} ${b[1] + dy} M ${a[0]} ${a[1]} L ${a[0] - dx} ${a[1] - dy} `;
    }
    if (d === drawn) return;
    drawn = d;
    corners.forEach(([cx, cy], i) => set(dots[i]!, { cx, cy }));
    // Twice, as the face does: Safari animates neither but draws the attribute.
    sides.setAttribute("d", d);
    sides.style.setProperty("d", `path("${d}")`);
  };
});

const rings = extender("isochron:rings", "dials, widening", (sheet) => {
  const svg = paper(sheet);
  const step = DIAL / RING;
  for (const r of series(DIAL * step, (r) => r * step, sheet.reach(100, 100))) {
    svg.append(
      el("circle", { cx: 100, cy: 100, r, fill: "none", stroke: "#2a333c", "stroke-width": 1.5 }),
    );
  }
});

export default [secants, rings];
