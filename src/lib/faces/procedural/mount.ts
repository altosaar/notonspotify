/**
 * The box a procedural face draws in.
 *
 * Shaped like a mirror's box (../clocksdev/index.ts) so that everything written
 * around the mirrors works on these without knowing the difference: the clock
 * mounts it the same way, the site's `.mirror-box` rules apply to it, and
 * ../outpaint can measure it, because the face is one <svg> with a viewBox.
 *
 * A face draws in its own units and never asks the browser how big anything
 * came out. No getBBox, getTotalLength or getBoundingClientRect on the way to a
 * frame: geometry is arithmetic here. (The tests run where nothing is laid out
 * and all three answer nought.)
 */
import { el, set } from "../outpaint/frame.ts";

export { el, set };

export interface Stage {
  /** What the clock is handed back as the face. */
  root: HTMLDivElement;
  /** Draw here. */
  svg: SVGSVGElement;
  /**
   * An id nobody else on the page has, for a gradient, a mask or a clip. The
   * gallery shows a dozen faces at once, and `url(#glow)` finds the first one
   * in the document, whoever's it is.
   */
  id(name: string): string;
  remove(): void;
}

let count = 0;

export function stage(
  host: HTMLElement,
  options: {
    /** x, y, width, height: the units the face is drawn in, and its shape. */
    viewBox: readonly [number, number, number, number];
    background: string;
  },
): Stage {
  const [x, y, width, height] = options.viewBox;
  const uid = ++count;

  const root = document.createElement("div");
  root.className = "mirror-box";
  Object.assign(root.style, {
    position: "relative",
    overflow: "hidden",
    // Height-driven and capped by width, as the mirrors are: the box fits inside
    // the clock area at its own ratio.
    aspectRatio: `${width} / ${height}`,
    height: "100%",
    width: "auto",
    maxWidth: "100%",
    maxHeight: "100%",
  });

  // The background is on a child and not on the box: ../outpaint/generic.ts
  // reads the colour to carry on with off the box's first element.
  const face = document.createElement("div");
  Object.assign(face.style, {
    position: "absolute",
    inset: "0",
    background: options.background,
  });

  const svg = el("svg", {
    viewBox: `${x} ${y} ${width} ${height}`,
    preserveAspectRatio: "xMidYMid meet",
    "aria-hidden": "true",
  });
  Object.assign(svg.style, { display: "block", width: "100%", height: "100%" });

  face.append(svg);
  root.append(face);
  host.append(root);

  return {
    root,
    svg,
    id: (name) => `procedural-${uid}-${name}`,
    remove: () => root.remove(),
  };
}
