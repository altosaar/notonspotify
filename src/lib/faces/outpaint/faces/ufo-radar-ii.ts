/**
 * An oscilloscope with a unit circle on it. The top panel is graph paper, a line
 * every 10 units; under it are two traces, sine and cosine, each on its own axis
 * and drawn by a pen at x=98 while the paper moves left. 120 samples make one
 * turn, 96/119 of a unit apart.
 *
 * So the paper and the axes go on both ways. The squares stop at y=100, where
 * the face stops them: the traces are on plain paper. What is left of a trace is
 * its past, already drawn, and continues (`history`). Right of the pen hasn't
 * happened yet, though a sine is periodic and can be filled in (`periodic`).
 */
import type { ClockTime } from "../../clocksdev/time.ts";
import { around, extender, turns, type Sheet } from "../extend.ts";
import { el } from "../frame.ts";

const PITCH = 96 / 119;
const TURN = 120 * PITCH;
const PANEL = { x: 0, y: 0, width: 100, height: 170 };

function scope(sheet: Sheet, future: boolean) {
  const { frame } = sheet;
  const [left, right] = [frame.x, frame.x + frame.width];
  sheet.div("back").style.background = "#0a0e17";
  const svg = sheet.svg("front");

  const tint = el(
    "linearGradient",
    { id: sheet.id("tint"), gradientUnits: "userSpaceOnUse", x1: 0, y1: 0, x2: 0, y2: 170 },
    el("stop", { offset: 0, "stop-color": "#7fe7ff", "stop-opacity": 0.06 }),
    el("stop", { offset: 1, "stop-color": "#7fe7ff", "stop-opacity": 0.02 }),
  );
  let grid = "";
  for (let y = 100; y > frame.y; y -= 10) {
    // Within the panel's height the panel's own lines take over in the middle.
    grid += y >= 0 ? `M${left} ${y}H0M100 ${y}H${right}` : `M${left} ${y}H${right}`;
  }
  for (let x = Math.ceil(left / 10) * 10; x < right; x += 10) {
    grid += `M${x} ${frame.y}V${x >= 0 && x <= 100 ? 0 : 100}`;
  }
  svg.append(
    el("defs", {}, tint),
    el("path", {
      d: around(frame, PANEL),
      fill: `url(#${sheet.id("tint")})`,
      "fill-rule": "evenodd",
    }),
    el("path", { d: grid, stroke: "#1c2b3a", "stroke-width": 0.25 }),
    el("path", {
      d: [112, 150].map((y) => `M${left} ${y}H0M100 ${y}H${right}`).join(""),
      stroke: "#243748",
      "stroke-width": 0.3,
    }),
  );

  // Each trace is a still wave slid along behind a window, rather than hundreds
  // of points written out again every frame.
  const window = el("clipPath", { id: sheet.id("window") });
  // Lapped a little: the ends of the face's are cut square to the slope, these aren't.
  window.append(el("rect", { x: left, y: 80, width: Math.max(0, 2.4 - left), height: 120 }));
  // The cosine's troughs go below the face's last line, which cuts them off.
  window.append(el("rect", { x: 2, y: PANEL.height, width: 96, height: 30 }));
  if (future) {
    window.append(el("rect", { x: 97.6, y: 80, width: Math.max(0, right - 97.6), height: 120 }));
  }
  svg.append(window);
  const waves = [
    { axis: 112, wave: Math.sin, color: "#7fe7ff" },
    { axis: 150, wave: Math.cos, color: "#ff6ec7" },
  ].map(({ axis, wave, color }) => {
    const points: string[] = [];
    const last = Math.ceil((right - 2) / PITCH) + 121;
    for (let i = Math.floor((left - 2) / PITCH) - 1; i <= last; i++) {
      points.push(`${2 + i * PITCH},${axis - wave(turns(i / 120)) * 22}`);
    }
    const line = el("polyline", {
      points: points.join(" "),
      fill: "none",
      stroke: color,
      "stroke-width": 0.9,
    });
    const glow = el("g", {}, el("g", { "clip-path": `url(#${sheet.id("window")})` }, line));
    // Outside the window, so the glow isn't cut square where the trace is.
    glow.style.filter = `drop-shadow(0 0 1.5px ${color})`;
    svg.append(glow);
    return line;
  });
  return (time: ClockTime) => {
    const slid = ((time.second + time.millisecond / 1000) / 60) * TURN;
    for (const wave of waves) wave.setAttribute("transform", `translate(${-slid} 0)`);
  };
}

export default [
  extender("ufo-radar-ii:history", "traces run back", (sheet) => scope(sheet, false)),
  extender("ufo-radar-ii:periodic", "traces run both ways", (sheet) => scope(sheet, true)),
];
