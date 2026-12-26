/**
 * A lit tabletop. The second hand ends at a lamp going round at r=43, the lamp
 * lights the table around it, and each hand throws a shadow away from it, 1.38
 * times as far from the lamp as the hand itself. Nothing in that stops at the
 * edge of the box except that the box does.
 *
 * So the table goes on, the light goes on falling off across it, and a shadow
 * that ran off the edge gets the rest of its length. The glow is laid out over
 * the whole box and the hands over the square in its middle, so in a tall box
 * the light sits off the end of the hand. That is the face's doing, and to meet
 * it at the seam this has to do the same.
 */
import type { ClockTime } from "../../clocksdev/time.ts";
import { extender, polar, turns } from "../extend.ts";
import { el, set } from "../frame.ts";

const SHADOW = 1.38;

const table = extender("shadow:table", "the rest of the table", (sheet) => {
  const { frame } = sheet;
  sheet.div("back").style.background = "#565656";
  const light = sheet.div("back");
  const svg = sheet.svg("back");

  const line = (opacity: number, blur: number) => {
    const shadow = el("line", {
      stroke: "#111",
      "stroke-width": 5.52,
      "vector-effect": "non-scaling-stroke",
      opacity,
    });
    shadow.style.filter = `blur(${blur}px)`;
    svg.append(shadow);
    return shadow;
  };
  const soft = [line(0.34, 3), line(0.34, 3)];
  const core = [line(0.22, 1), line(0.22, 1)];

  const { x, y, width, height } = frame.seed;
  return (time: ClockTime) => {
    const second = turns((time.second + time.millisecond / 1000) / 60);
    const minute = turns((time.minute + time.second / 60 + time.millisecond / 60000) / 60);
    const hour = turns(((time.hour % 12) + time.minute / 60 + time.second / 3600) / 12);
    const lamp = polar(50, 50, 43, second);

    const cast = (point: [number, number]) =>
      point.map((v, i) => lamp[i]! + (v - lamp[i]!) * SHADOW) as [number, number];
    [
      [hour, 25],
      [minute, 38],
    ].forEach(([angle, length], i) => {
      const [x1, y1] = cast(polar(50, 50, -2.5, angle!));
      const [x2, y2] = cast(polar(50, 50, length!, angle!));
      set(soft[i]!, { x1, y1, x2, y2 });
      set(core[i]!, { x1, y1, x2, y2 });
    });

    // The face says `circle at x% y%`, which reaches to the box's furthest
    // corner. Out here that has to be spelled out, or it would be the stage's.
    const [fx, fy] = [lamp[0] / 100, lamp[1] / 100];
    const radius =
      Math.hypot(Math.max(fx, 1 - fx) * width, Math.max(fy, 1 - fy) * height) * frame.scale;
    const [px, py] = sheet.px(x + fx * width, y + fy * height);
    light.style.background =
      `radial-gradient(circle ${radius}px at ${px}px ${py}px, rgb(255 255 245 / 14%), ` +
      `rgb(255 255 245 / 6%) 12%, transparent 38%)`;
  };
});

export default [table];
