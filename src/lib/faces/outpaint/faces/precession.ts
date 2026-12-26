/**
 * Three arms end to end, hour 11 long, minute 17, second 27, each turning
 * relative to the one it is on, and round the joint each turns on a dotted orbit
 * as wide as it is long. 11, 17, 27: each is the last times the golden ratio,
 * give or take. Behind them, a glow that fades into the dark.
 *
 * So the orbits go on by that ratio. About the joints they belong to, they make
 * three families of rings, each a little off centre from the next and shifting as
 * the arms turn (`orbits`). About the origin instead, they are how far a fourth
 * arm would reach, and a fifth (`reach`), and stay still. The glow goes on by
 * its own gradient.
 */
import type { ClockTime } from "../../clocksdev/time.ts";
import { extender, polar, series, turns, type Sheet } from "../extend.ts";
import { el } from "../frame.ts";

const PHI = (1 + Math.sqrt(5)) / 2;
const ARMS = [11, 17, 27];
/** The picture is 60 across the middle and an orbit's centre is at most 11 + 17
 *  off it, so from here out an orbit can't cross the arms. */
const CLEAR = 60 + 11 + 17;

const ORBIT = {
  fill: "none",
  stroke: "rgb(255 255 255 / 12%)",
  "stroke-width": 0.45,
  "stroke-dasharray": "1 2.4",
  "vector-effect": "non-scaling-stroke",
};

function dark(sheet: Sheet) {
  const { seed, scale } = sheet.frame;
  const [x, y] = sheet.px(seed.x + seed.width / 2, seed.y + seed.height / 2);
  const radius = (Math.hypot(seed.width, seed.height) / 2) * scale;
  sheet.div("back").style.background =
    `radial-gradient(circle ${radius}px at ${x}px ${y}px, #17202a 0%, #080a0d 65%)`;
  return sheet.svg("front");
}

const orbits = extender("precession:orbits", "orbits, widening", (sheet) => {
  const svg = dark(sheet);
  const end = sheet.reach(0, 0) + CLEAR;
  const families = ARMS.map((length) => {
    const group = el("g", ORBIT);
    const all = series(length, (r) => r * PHI, end);
    group.append(...all.filter((r) => r > CLEAR).map((r) => el("circle", { r })));
    svg.append(group);
    return group;
  });
  return (time: ClockTime) => {
    const m = time.minute + time.second / 60;
    const hour = turns(((time.hour % 12) + m / 60) / 12);
    const elbow = polar(0, 0, ARMS[0]!, hour);
    const wrist = polar(...elbow, ARMS[1]!, hour + turns(m / 60));
    [[0, 0], elbow, wrist].forEach(([x, y], i) =>
      families[i]!.setAttribute("transform", `translate(${x} ${y})`),
    );
  };
});

const reach = extender("precession:reach", "how far more arms go", (sheet) => {
  const svg = dark(sheet);
  let [arm, r] = [ARMS[2]!, 11 + 17 + 27];
  const end = sheet.reach(0, 0);
  while ((r += arm *= PHI) < end) svg.append(el("circle", { r, ...ORBIT }));
});

export default [orbits, reach];
