/**
 * A race track seen from above: three lanes, seconds inside, hours outside, each
 * a rounded rectangle 32 wider and 32 taller than the last with corners about 10
 * rounder, and a dashed start line across all three at the top of the lap.
 *
 * So the track gets more lanes outside the hour's, by the same steps, and the
 * start line goes on across them. Empty lanes: there are only three cars.
 */
import { extender } from "../extend.ts";
import { el } from "../frame.ts";

const lanes = extender("photo-phinish:lanes", "more lanes", (sheet) => {
  const { frame } = sheet;
  sheet.div("back").style.background = "#101418";
  const svg = sheet.svg("front");
  // Until the last lane's corners are past the stage's, which the straights
  // reach well before.
  const count = Math.min(200, Math.ceil(sheet.reach(110, 75) / 16));
  for (let i = 1; i <= count; i++) {
    const [width, height] = [196 + 32 * i, 126 + 32 * i];
    svg.append(
      el("rect", {
        x: 110 - width / 2,
        y: 75 - height / 2,
        width,
        height,
        rx: 45 + 10.5 * i,
        fill: "none",
        stroke: "#1c232b",
        "stroke-width": 14,
      }),
    );
  }
  // Three on, three off, from y=6. Started a whole number of those further up,
  // it arrives there in step.
  const start = 6 - 6 * Math.ceil(Math.max(0, 6 - frame.y) / 6);
  svg.append(
    el("line", {
      x1: 110,
      y1: start,
      x2: 110,
      y2: 6,
      stroke: "#8fa0b0",
      "stroke-width": 2,
      "stroke-dasharray": "3 3",
    }),
  );
});

export default [lanes];
