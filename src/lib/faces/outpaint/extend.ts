/**
 * What the per-face continuations are written in.
 *
 * Each one is a function that draws a still picture for the frame it is given
 * and, if anything in it moves, returns the function that moves it. When the
 * stage changes size the whole picture is thrown away and drawn again: it is a
 * few dozen shapes, and there is then only one way for them to get there.
 */
import type { ClockTime } from "../clocksdev/time.ts";
import type { FaceInput } from "../kit.ts";
import { layer, sheet, type Frame, type Rect } from "./frame.ts";
import type { Outpainter } from "./types.ts";

export interface Sheet {
  frame: Frame;
  /** To read the face's own elements when their size is only known by looking. */
  seed: HTMLElement;
  /**
   * An <svg> in the face's units. `back` is under the seed, whose background is
   * opaque and hides the middle of it. `front` is over it, for a picture that is
   * smaller than its box: there the seam is inside the box, and nothing drawn
   * underneath could reach it.
   */
  svg(where: Where): SVGSVGElement;
  /** The same as a <div>, for what only CSS can draw. In pixels: see `px`. */
  div(where: Where): HTMLDivElement;
  /** Units to pixels from the stage's top left corner. */
  px(x: number, y: number): [number, number];
  /** One of the face's elements, in units. */
  rect(element: Element): Rect;
  /** How far the furthest corner of the stage is from here. */
  reach(x: number, y: number): number;
  /** An id nobody else has: the picker shows ten faces at once. */
  id(name: string): string;
}

type Where = "back" | "front";
type Move = (time: ClockTime, input: FaceInput) => void;

let count = 0;

export function extender(
  id: string,
  label: string,
  draw: (sheet: Sheet) => Move | void,
): Outpainter {
  return {
    id,
    label,
    mount(ctx) {
      const back = sheet(document.createElement("div"));
      const front = sheet(document.createElement("div"));
      const on = { back, front };
      const uid = ++count;
      let move: Move | void;

      const redraw = () => {
        back.replaceChildren();
        front.replaceChildren();
        move = undefined;
        const frame = ctx.frame();
        if (!frame) return;
        const { left, top } = ctx.stage.getBoundingClientRect();
        move = draw({
          frame,
          seed: ctx.seed,
          svg(where) {
            const svg = layer(frame);
            on[where].append(svg);
            return svg;
          },
          div(where) {
            const div = sheet(document.createElement("div"));
            on[where].append(div);
            return div;
          },
          px: (x, y) => [(x - frame.x) * frame.scale, (y - frame.y) * frame.scale],
          rect(element) {
            const r = element.getBoundingClientRect();
            return {
              x: (r.left - left) / frame.scale + frame.x,
              y: (r.top - top) / frame.scale + frame.y,
              width: r.width / frame.scale,
              height: r.height / frame.scale,
            };
          },
          reach: (x, y) =>
            Math.hypot(
              Math.max(x - frame.x, frame.x + frame.width - x),
              Math.max(y - frame.y, frame.y + frame.height - y),
            ),
          id: (name) => `outpaint-${uid}-${name}`,
        });
      };

      redraw();
      ctx.stage.prepend(back);
      ctx.stage.append(front);
      return {
        update: (input, time) => move?.(time, input),
        resize: redraw,
        destroy() {
          back.remove();
          front.remove();
        },
      };
    },
  };
}

/** The whole frame with a rectangle cut out of it. Needs an evenodd fill. */
export function around(frame: Rect, hole: Rect): string {
  const box = ({ x, y, width, height }: Rect) => `M${x} ${y}h${width}v${height}h${-width}z`;
  return box(frame) + box(hole);
}

/** Geometric or arithmetic, a series that starts outside the seed and stops
 *  once it has left the stage. The cap is for a stage that measures oddly. */
export function series(first: number, next: (r: number) => number, end: number): number[] {
  const out: number[] = [];
  for (let r = first; r < end && out.length < 200; r = next(r)) out.push(r);
  return out;
}

const TAU = Math.PI * 2;

/** A point at a clock angle, in radians: 0 is twelve, and it runs clockwise. */
export const polar = (cx: number, cy: number, r: number, angle: number): [number, number] => [
  cx + Math.sin(angle) * r,
  cy - Math.cos(angle) * r,
];

export const turns = (fraction: number) => fraction * TAU;
