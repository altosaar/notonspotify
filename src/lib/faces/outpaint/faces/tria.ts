/**
 * An equilateral triangle, near enough, whose sides are tracks: hours run from
 * the apex to the left corner, minutes from left to right, seconds from right
 * back up to the apex. The tracks are three faint lines that stop where they
 * meet.
 *
 * So they can go on past the corners (`lines`); or the triangle is one cell of
 * the triangular lattice, folded over its own sides (`lattice`); or it is one of
 * a family of triangles about a common centre (`nested`).
 */
import type { ClockTime } from "../../clocksdev/time.ts";
import { extender, series, type Sheet } from "../extend.ts";
import { el } from "../frame.ts";

type Point = [number, number];
const APEX: Point = [50, 17];
const LEFT: Point = [17, 75];
const RIGHT: Point = [83, 75];
const TRACK = { stroke: "rgb(255 255 255 / 11%)", "stroke-width": 0.42, fill: "none" };

const paper = (sheet: Sheet) => {
  sheet.div("back").style.background = "#050505";
  return sheet.svg("front");
};

const lines = extender("tria:lines", "sides run on", (sheet) => {
  const svg = paper(sheet);
  const far = sheet.reach(50, 50) * 2;
  let d = "";
  for (const [from, to] of [
    [APEX, LEFT],
    [LEFT, RIGHT],
    [RIGHT, APEX],
  ] as const) {
    const k = far / Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dy] = [(to[0] - from[0]) * k, (to[1] - from[1]) * k];
    // Outward from both corners, leaving the side itself to the face.
    d += `M${from}l${-dx} ${-dy}M${to}l${dx} ${dy}`;
  }
  svg.append(el("path", { d, ...TRACK }));
});

const nested = extender("tria:nested", "triangles in triangles", (sheet) => {
  const svg = paper(sheet);
  const cy = (17 + 75 + 75) / 3;
  // The nearest a side comes to the centre is a third of the height, so that is
  // what has to clear the corners.
  const end = (sheet.reach(50, cy) * 3) / (75 - 17);
  for (const k of [...series(1.5, (r) => r * 1.5, end), end]) {
    const at = ([x, y]: Point): Point => [50 + (x - 50) * k, cy + (y - cy) * k];
    svg.append(el("path", { d: `M${at(APEX)}L${at(LEFT)}L${at(RIGHT)}z`, ...TRACK }));
  }
});

/** The three progress strokes as the face draws them, gradients and all. */
const STROKES = [
  { key: "hours", from: APEX, to: LEFT, width: 2.5, stops: ["0 #f1ffad", "1 #ff755f"] },
  { key: "minutes", from: LEFT, to: RIGHT, width: 1.7, stops: ["0 #ff755f", "1 #a86dff"] },
  {
    key: "seconds",
    from: RIGHT,
    to: APEX,
    width: 0.9,
    stops: ["0 #a86dff", "0.52 #64dfff", "1 #f1ffad"],
  },
];

const progress = (time: ClockTime) => [
  ((time.hour % 12) + time.minute / 60 + time.second / 3600) / 12,
  (time.minute + time.second / 60 + time.millisecond / 60000) / 60,
  (time.second + time.millisecond / 1000) / 60,
];

/**
 * Folding a triangle over a side leaves that side where it was, so neighbours
 * share it and its progress with it. Colour the corners left, right, apex and
 * the colours hold right across the lattice; which two a side joins says which
 * unit it is and which way it runs.
 *
 * The triangle is a degree off equilateral, so the lattice is the sheared one
 * its own sides generate. Reflecting it truly would leave slivers.
 */
const lattice = extender("tria:lattice", "folded over its sides", (sheet) => {
  const { frame } = sheet;
  const svg = paper(sheet);
  const defs = el("defs");
  const tracks = el("g", TRACK);
  const strokes = STROKES.map(() => el("g"));
  svg.append(defs, tracks, ...strokes);

  // One line per unit, drawn once and stamped wherever that side comes up: the
  // whole lattice then moves by setting three attributes.
  const lines = STROKES.map(({ key, from, to, width, stops }) => {
    const ends = { x1: from[0], y1: from[1], x2: to[0], y2: to[1] };
    const line = el("line", {
      id: sheet.id(key),
      ...ends,
      pathLength: 1,
      stroke: `url(#${sheet.id(`${key}-ink`)})`,
      "stroke-width": width,
      "stroke-linecap": "round",
    });
    const ink = el("linearGradient", {
      id: sheet.id(`${key}-ink`),
      gradientUnits: "userSpaceOnUse",
      ...ends,
    });
    for (const stop of stops) {
      const [offset, color] = stop.split(" ");
      ink.append(el("stop", { offset: offset!, "stop-color": color! }));
    }
    defs.append(ink, line);
    return line;
  });

  const corner = (i: number, j: number) => ({
    at: [17 + 66 * i + 33 * j, 75 - 58 * j] as Point,
    // 0 is a left corner, 1 a right, 2 an apex.
    kind: (((i + 2 * j) % 3) + 3) % 3,
  });
  const side = (a: ReturnType<typeof corner>, b: ReturnType<typeof corner>) => {
    const [xs, ys] = [
      [a.at[0], b.at[0]],
      [a.at[1], b.at[1]],
    ];
    if (Math.max(...xs) < frame.x - 3 || Math.min(...xs) > frame.x + frame.width + 3) return;
    if (Math.max(...ys) < frame.y - 3 || Math.min(...ys) > frame.y + frame.height + 3) return;
    // Hours leave an apex, minutes a left corner, seconds a right one.
    const [from, to] = (a.kind + 1) % 3 === b.kind ? [a, b] : [b, a];
    const unit = (from.kind + 1) % 3;
    const { from: p, to: q } = STROKES[unit]!;
    const [px, py, qx, qy] = [
      q[0] - p[0],
      q[1] - p[1],
      to.at[0] - from.at[0],
      to.at[1] - from.at[1],
    ];
    const size = px * px + py * py;
    const cos = (qx * px + qy * py) / size;
    const sin = (qy * px - qx * py) / size;
    const e = from.at[0] - cos * p[0] + sin * p[1];
    const f = from.at[1] - sin * p[0] - cos * p[1];
    tracks.append(el("line", { x1: a.at[0], y1: a.at[1], x2: b.at[0], y2: b.at[1] }));
    strokes[unit]!.append(
      el("use", {
        href: `#${sheet.id(STROKES[unit]!.key)}`,
        transform: `matrix(${cos} ${sin} ${-sin} ${cos} ${e} ${f})`,
      }),
    );
  };

  const [top, bottom] = [frame.y, frame.y + frame.height];
  for (let j = Math.floor((75 - bottom) / 58) - 1; j <= Math.ceil((75 - top) / 58); j++) {
    const first = Math.floor((frame.x - 17 - 33 * j) / 66) - 1;
    for (let i = first; i <= first + Math.ceil(frame.width / 66) + 2; i++) {
      const [a, b, c] = [corner(i, j), corner(i + 1, j), corner(i, j + 1)];
      // The cell at the origin is the face.
      if (i === 0 && j === 0) continue;
      side(a, b);
      side(a, c);
      side(b, c);
    }
  }
  return (time) =>
    progress(time).forEach((p, i) => lines[i]!.setAttribute("stroke-dasharray", `${p} 1`));
});

export default [lines, lattice, nested];
