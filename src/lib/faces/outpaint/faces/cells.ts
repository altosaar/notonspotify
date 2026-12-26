/**
 * A dish of glowing cells that gather into the digits of the time, and drift and
 * breathe while they are there. The light in the dish comes from near the top of
 * it, and its colour follows the hour round. A cell a digit has no use for fades
 * out: there are always more of them than are spelling anything.
 *
 * So the dish goes on: its light, by the face's own gradient, over the whole
 * stage (`flat`), and in it the cells that weren't called on, thinly scattered
 * and at rest, spelling nothing (`dish`).
 */
import type { ClockTime } from "../../clocksdev/time.ts";
import { extender, type Sheet } from "../extend.ts";
import { el, set } from "../frame.ts";

/** The face's, so its cells and these are irregular in the same way. */
const hash = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

const secondsOf = (time: ClockTime) => time.hour * 3600 + time.minute * 60 + time.second;

function light(sheet: Sheet) {
  const { seed, scale } = sheet.frame;
  const div = sheet.div("back");
  // The face's `130% 130% at 50% 15%`, which are percentages of its own box.
  const [x, y] = sheet.px(seed.x + seed.width * 0.5, seed.y + seed.height * 0.15);
  div.style.background =
    `radial-gradient(${seed.width * scale * 1.3}px ${seed.height * scale * 1.3}px at ${x}px ${y}px, ` +
    `hsl(var(--hue, 150) 42% 8%) 0%, #04070a 55%, #01050b 100%)`;
  return (time: ClockTime) => {
    const hue = Math.round(150 + 60 * Math.sin((secondsOf(time) / 86400) * Math.PI * 2));
    div.parentElement?.style.setProperty("--hue", String(hue));
    return hue;
  };
}

/** One of the face's radial gradients. */
const glow = (id: string, stops: [string, string, number][]) =>
  el(
    "radialGradient",
    { id },
    ...stops.map(([offset, color, opacity]) => {
      const stop = el("stop", { offset, "stop-opacity": opacity });
      stop.style.stopColor = color;
      return stop;
    }),
  );

const PITCH = 11;

const dish = extender("cells:dish", "idle cells in the dish", (sheet) => {
  const { frame } = sheet;
  const tint = light(sheet);
  const svg = sheet.svg("front");
  const [memb, nuc, spark] = ["memb", "nuc", "spark"].map((name) => sheet.id(name));
  svg.append(
    el(
      "defs",
      {},
      glow(memb!, [
        ["0", "hsl(var(--hue) 92% 70%)", 0.74],
        ["0.52", "hsl(var(--hue) 94% 56%)", 0.4],
        ["1", "hsl(var(--hue) 94% 48%)", 0],
      ]),
      glow(nuc!, [
        ["0", "hsl(calc(var(--hue) + 34) 100% 94%)", 1],
        ["0.55", "hsl(var(--hue) 100% 76%)", 0.7],
        ["1", "hsl(var(--hue) 100% 62%)", 0],
      ]),
      glow(spark!, [
        ["0", "#fff", 0.95],
        ["0.55", "hsl(calc(var(--hue) + 40) 100% 92%)", 0.5],
        ["1", "hsl(var(--hue) 100% 85%)", 0],
      ]),
    ),
  );

  // A jittered grid with most of it left out: scattered, but never in clumps,
  // and the same every time.
  const cells: { x: number; y: number; s: number; node: SVGGElement }[] = [];
  // The digits' own band, and some room round it to be read in.
  const near = (x: number, y: number) => x > -5 && x < 51.2 && y > -5 && y < 13.6;
  const [cols, rows] = [Math.ceil(frame.width / PITCH), Math.ceil(frame.height / PITCH)];
  for (let i = 0; i < cols * rows && cells.length < 200; i++) {
    const s = i + 1000;
    if (hash(s) > 0.34) continue;
    const x = frame.x + ((i % cols) + hash(s + 1)) * PITCH;
    const y = frame.y + (Math.floor(i / cols) + hash(s + 2)) * PITCH;
    if (near(x, y)) continue;
    const spot = (n: number, amount: number) => (hash(s + n) * 2 - 1) * amount;
    const membrane = el("ellipse", { rx: 0.82, ry: 0.72, fill: `url(#${memb})` });
    set(membrane, { "stroke-width": 0.05, "stroke-opacity": 0.55 });
    membrane.style.stroke = "hsl(calc(var(--hue) + 18) 96% 84%)";
    const node = el(
      "g",
      // At most as bright as the face lets a cell be when it is off the beat.
      { opacity: 0.2 + 0.35 * hash(s + 4) },
      membrane,
      el("circle", { cx: spot(11, 0.18), cy: spot(13, 0.18), r: 0.3, fill: `url(#${nuc})` }),
      el("circle", {
        cx: -0.24 + spot(17, 0.08),
        cy: -0.22 + spot(19, 0.08),
        r: 0.13,
        fill: `url(#${spark})`,
      }),
    );
    node.style.transition = "transform 1s linear";
    svg.append(node);
    cells.push({ x, y, s, node });
  }

  let shown = -1;
  return (time) => {
    // Once a second, and a transition in between, as the face does it.
    const t = secondsOf(time);
    if (t === shown) return;
    shown = t;
    svg.style.setProperty("--hue", String(tint(time)));
    for (const { x, y, s, node } of cells) {
      const breath = 0.18 * Math.sin(t * (0.62 + 0.18 * hash(s + 5)) + s * 0.5);
      const squish = 0.05 * Math.sin(t * 0.95 + s * 1.7 + 1.7);
      // Further than the face's cells go, which have a place to keep to.
      const dx = 1.2 * Math.sin(t * 0.09 + s * 1.7);
      const dy = 1.2 * Math.cos(t * 0.07 + s * 2.1);
      node.style.transform =
        `translate(${x + dx}px, ${y + dy}px) rotate(${7 * Math.sin(t * 0.55 + s * 2.3)}deg) ` +
        `scale(${1 + breath + squish}, ${1 + breath - squish})`;
    }
  };
});

const flat = extender("cells:flat", "the light in the dish", (sheet) => {
  const tint = light(sheet);
  return (time) => void tint(time);
});

export default [dish, flat];
