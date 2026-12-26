/**
 * The one piece of geometry every continuation shares: the stage, measured in
 * the face's own units.
 *
 * A face that draws a ring at r=88 in a 200-unit viewBox can then be continued
 * by drawing one at r=106, with no arithmetic about padding, max-widths or
 * letterboxing. All of that is already in where the browser put the <svg>, so it
 * is measured rather than worked out again here.
 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The stage's visible rectangle, in the face's units. */
export interface Frame extends Rect {
  /** CSS pixels per unit. */
  scale: number;
  /** The seed box, in the same units. */
  seed: Rect;
}

const NS = "http://www.w3.org/2000/svg";
const ALIGN: Record<string, number> = { Min: 0, Mid: 0.5, Max: 1 };

/**
 * `picture` is where the <svg> element is on screen, `units` its viewBox. The
 * two seldom have the same shape, and preserveAspectRatio says what gives.
 */
export function frameFrom(
  stage: Rect,
  seed: Rect,
  picture: Rect,
  units: Rect,
  aspect = "xMidYMid meet",
): Frame | null {
  if (!(stage.width && stage.height && picture.width && picture.height)) return null;
  if (!(units.width && units.height)) return null;
  const fit = aspect.includes("slice") ? Math.max : Math.min;
  const scale = fit(picture.width / units.width, picture.height / units.height);
  const [, ax = "Mid", ay = "Mid"] = /x(M\w\w)Y(M\w\w)/.exec(aspect) ?? [];
  // Where the units' own (0, 0) is on screen.
  const left = picture.x + (picture.width - units.width * scale) * ALIGN[ax]! - units.x * scale;
  const top = picture.y + (picture.height - units.height * scale) * ALIGN[ay]! - units.y * scale;
  const convert = (rect: Rect): Rect => ({
    x: (rect.x - left) / scale,
    y: (rect.y - top) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  });
  return { ...convert(stage), scale, seed: convert(seed) };
}

const viewBox = (svg: Element): Rect | null => {
  const [x, y, width, height] = (svg.getAttribute("viewBox") ?? "").split(/[\s,]+/).map(Number);
  return height ? { x: x!, y: y!, width: width!, height } : null;
};

/** The <svg> a face is drawn in, if it is drawn in one. */
const pictureOf = (seed: HTMLElement) => seed.querySelector("svg[viewBox]");

export function measure(stage: HTMLElement, seed: HTMLElement): Frame | null {
  const box = seed.getBoundingClientRect();
  const svg = pictureOf(seed);
  const units = svg && viewBox(svg);
  if (svg && units) {
    return frameFrom(
      stage.getBoundingClientRect(),
      box,
      svg.getBoundingClientRect(),
      units,
      svg.getAttribute("preserveAspectRatio") ?? undefined,
    );
  }
  // Laid out in HTML: the box is a hundred units across, and as many down as
  // keep the units square.
  const down = box.width ? (100 * box.height) / box.width : 0;
  return frameFrom(stage.getBoundingClientRect(), box, box, {
    x: 0,
    y: 0,
    width: 100,
    height: down,
  });
}

/** Everything that decides a frame, as something two of can be compared. */
export function shapeOf(stage: HTMLElement, seed: HTMLElement): string {
  return [stage, seed, pictureOf(seed)]
    .map((element) => {
      const r = element?.getBoundingClientRect();
      return r ? [r.x, r.y, r.width, r.height].join() : "";
    })
    .join("|");
}

type Attributes = Record<string, string | number>;

export function el<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Attributes = {},
  ...children: Element[]
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(NS, name);
  set(element, attributes);
  element.append(...children);
  return element;
}

export function set(element: Element, attributes: Attributes): void {
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
}

/**
 * A sheet the size of the stage. Styled inline because it is used on two pages
 * with two stylesheets, and sized outright because the stage is a grid that
 * centres its items: an inset alone would shrink to fit.
 */
export function sheet<T extends HTMLElement | SVGSVGElement>(element: T): T {
  Object.assign(element.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    overflow: "hidden",
    pointerEvents: "none",
  });
  element.setAttribute("aria-hidden", "true");
  return element;
}

/** A full-stage <svg> whose viewBox is the frame. Pass one back to refit it. */
export function layer(frame: Frame, svg: SVGSVGElement = sheet(el("svg"))): SVGSVGElement {
  set(svg, {
    viewBox: `${frame.x} ${frame.y} ${frame.width} ${frame.height}`,
    preserveAspectRatio: "none",
  });
  return svg;
}
