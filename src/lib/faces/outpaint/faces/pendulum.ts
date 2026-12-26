/**
 * A pendulum hung from a short bar at y=14, pivoting at (100, 18), with the path
 * its bob takes dotted in 165 below: 18 degrees either side, all it ever swings.
 * The bar is a piece of whatever it hangs from, and the path a piece of a circle.
 *
 * So the bar runs on as a ceiling, and the path as the rest of its circle, dots
 * in step where they leave the face, up to that ceiling and no further.
 */
import { extender } from "../extend.ts";
import { el } from "../frame.ts";

const R = 165;
const SWING = (18 * Math.PI) / 180;

const ceiling = extender("pendulum:ceiling", "a ceiling to hang from", (sheet) => {
  const { frame } = sheet;
  sheet.div("back").style.background = "#101418";
  const svg = sheet.svg("front");
  svg.append(
    el("path", {
      d: `M${frame.x} 14H82M118 14H${frame.x + frame.width}`,
      stroke: "#2a333c",
      "stroke-width": 3,
    }),
  );
  // The ceiling's underside is at 15.5; the circle meets it just above the pivot.
  const up = 18 - 15.5;
  const [dx, dy] = [Math.sin(SWING) * R, Math.cos(SWING) * R];
  const out = Math.sqrt(R * R - up * up);
  // Two on, five off. The face draws left to right, so its right end is wherever
  // its length leaves it, and its left, run backwards, starts with a gap.
  const phase = (2 * SWING * R) % 7;
  const half = (side: 1 | -1, offset: number) =>
    el("path", {
      d: `M${100 + side * dx} ${18 + dy}A${R} ${R} 0 0 ${side === 1 ? 0 : 1} ${100 + side * out} 15.5`,
      fill: "none",
      stroke: "#2a333c",
      "stroke-width": 1,
      "stroke-dasharray": "2 5",
      "stroke-dashoffset": offset,
      "stroke-linecap": "round",
    });
  // The bob hangs in front of its path and reaches past the end of the face's, so
  // there is a hole here the shape of it, swung by the same transition.
  const { x, y, width, height } = frame;
  const bob = el("circle", { cx: 100, cy: 18 + R, r: 15, fill: "#000" });
  bob.style.transformOrigin = "100px 18px";
  bob.style.transition = "transform 1s ease-in-out";
  const mask = el(
    "mask",
    { id: sheet.id("bob"), maskUnits: "userSpaceOnUse", x, y, width, height },
    el("rect", { x, y, width, height, fill: "#fff" }),
    bob,
  );
  svg.append(mask, el("g", { mask: `url(#${sheet.id("bob")})` }, half(1, phase), half(-1, 2)));
  return (time) => {
    bob.style.transform = `rotate(${time.second % 2 ? -18 : 18}deg)`;
  };
});

export default [ceiling];
