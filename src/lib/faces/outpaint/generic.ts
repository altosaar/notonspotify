/**
 * The methods that need to know nothing about the face.
 *
 * Each is an ordinary answer to an ordinary question, what to put past the edge
 * of a picture, under its ordinary name: constant, reflect and wrap are the
 * border modes of any image library, and ambient is what video players do with
 * the bars. Replicating the edge pixels is the one missing, on purpose: it needs
 * the pixels, and a live DOM will not give them up.
 */
import type { FaceHandle, FaceInput } from "../kit.ts";
import { sheet } from "./frame.ts";
import type { Context, Outpainter, Painted } from "./types.ts";

const still = (destroy: () => void): Painted => ({ update() {}, resize() {}, destroy });

/** Inline styles, and the way back to what was there before. */
function restyle(element: HTMLElement | SVGElement, styles: Partial<CSSStyleDeclaration>) {
  const before = element.style.cssText;
  Object.assign(element.style, styles);
  return () => {
    element.style.cssText = before;
  };
}

/**
 * The colour at the face's edge. Two of them paint a gradient and no colour, so
 * for those it is the last stop. The manifest is the last resort rather than the
 * first: it is the surround clocks.dev shows a face in, not always the face's.
 */
export function backgroundOf(seed: HTMLElement, fallback: string | null | undefined): string {
  const root = seed.firstElementChild;
  if (root) {
    const { backgroundColor, backgroundImage } = getComputedStyle(root);
    if (backgroundColor && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(backgroundColor)) {
      return backgroundColor;
    }
    const stop = backgroundImage?.match(/rgba?\([^)]+\)/g)?.at(-1);
    if (stop) return stop;
  }
  return fallback ?? "transparent";
}

function fill(ctx: Context): () => void {
  const paint = sheet(document.createElement("div"));
  const color = backgroundOf(ctx.seed, ctx.entry?.background);
  paint.style.background = color;
  ctx.stage.prepend(paint);
  // The box too: a face shorter than it leaves the manifest's colour showing.
  const undo = restyle(ctx.seed, { background: color });
  return () => {
    undo();
    paint.remove();
  };
}

const none: Outpainter = { id: "none", label: "nothing", mount: () => still(() => {}) };

const flat: Outpainter = {
  id: "flat",
  label: "its background",
  mount: (ctx) => still(fill(ctx)),
};

/** Most of these lay themselves out in whatever box they get. This gives them
 *  the stage, which makes it the author's answer rather than ours. */
const reflow: Outpainter = {
  id: "reflow",
  label: "the face, laid out to fit",
  mount: ({ seed }) =>
    still(
      restyle(seed, {
        position: "absolute",
        inset: "0",
        width: "100%",
        height: "100%",
        maxWidth: "none",
        maxHeight: "none",
        aspectRatio: "auto",
      }),
    ),
};

/** Several faces draw more than their box shows. Nothing moves; the edges go. */
const uncrop: Outpainter = {
  id: "uncrop",
  label: "what the box cuts off",
  mount(ctx) {
    const undo = [fill(ctx), restyle(ctx.seed, { overflow: "visible" })];
    for (const element of ctx.seed.querySelectorAll<HTMLElement | SVGElement>("*")) {
      // Inside an <svg> an overflow is a marker's or a symbol's, not a crop.
      if (element.parentElement?.closest("svg")) continue;
      if (getComputedStyle(element).overflow === "visible") continue;
      undo.push(restyle(element, { overflow: "visible" }));
    }
    return still(() => undo.reverse().forEach((step) => step()));
  },
};

/** Another of the face, in a host the size of the seed, so that it lays itself
 *  out the same whatever is then done to the host. */
function copy(ctx: Context, into: HTMLElement, input: FaceInput) {
  const host = document.createElement("div");
  Object.assign(host.style, { position: "absolute", overflow: "hidden" });
  into.append(host);
  const handle = ctx.face.mount(host, input);
  Object.assign(handle.root.style, { width: "100%", height: "100%", aspectRatio: "auto" });
  return { host, handle };
}

/** The seed's place on the stage, in pixels. */
function place({ stage, seed }: Context) {
  const outer = stage.getBoundingClientRect();
  const box = seed.getBoundingClientRect();
  return {
    x: box.left - outer.left,
    y: box.top - outer.top,
    width: box.width,
    height: box.height,
    across: outer.width,
    down: outer.height,
  };
}

/** Reflect padding and wrap padding differ by whether every other copy is
 *  turned over. */
function copies(id: string, label: string, flip: boolean): Outpainter {
  return {
    id,
    label,
    mount(ctx) {
      const holder = sheet(document.createElement("div"));
      ctx.stage.prepend(holder);
      const live = new Map<string, { host: HTMLElement; handle: FaceHandle }>();
      let last = ctx.initial;

      const resize = () => {
        const { x, y, width, height, across, down } = place(ctx);
        const wanted = new Set<string>();
        if (width && height) {
          // How many it takes to get past each edge. Half a pixel is rounding.
          const count = (gap: number, size: number) =>
            Math.min(6, Math.max(0, Math.ceil((gap - 0.5) / size)));
          const [left, right] = [count(x, width), count(across - x - width, width)];
          const [up, under] = [count(y, height), count(down - y - height, height)];
          for (let i = -left; i <= right; i++) {
            for (let j = -up; j <= under; j++) if (i || j) wanted.add(`${i},${j}`);
          }
        }
        for (const [key, { host, handle }] of live) {
          if (wanted.has(key)) continue;
          handle.destroy();
          host.remove();
          live.delete(key);
        }
        for (const key of wanted) {
          const [i, j] = key.split(",").map(Number) as [number, number];
          const at = live.get(key) ?? copy(ctx, holder, last);
          live.set(key, at);
          Object.assign(at.host.style, {
            left: `${x + i * width}px`,
            top: `${y + j * height}px`,
            width: `${width}px`,
            height: `${height}px`,
            transform: flip ? `scale(${i % 2 ? -1 : 1}, ${j % 2 ? -1 : 1})` : "",
          });
        }
      };

      const destroy = () => {
        for (const { handle } of live.values()) handle.destroy();
        live.clear();
        holder.remove();
      };
      try {
        resize();
      } catch (error) {
        // The copies already up would go on running with nobody to stop them.
        destroy();
        throw error;
      }
      return {
        update(input) {
          last = input;
          for (const { handle } of live.values()) handle.update(input);
        },
        resize,
        destroy,
      };
    },
  };
}

const ambient: Outpainter = {
  id: "ambient",
  label: "its own glow",
  mount(ctx) {
    const holder = sheet(document.createElement("div"));
    ctx.stage.prepend(holder);
    let made: ReturnType<typeof copy>;
    try {
      made = copy(ctx, holder, ctx.initial);
    } catch (error) {
      holder.remove();
      throw error;
    }
    const { host, handle } = made;
    const resize = () => {
      const { width, height, across, down } = place(ctx);
      if (!width || !height) return;
      // Over by a tenth, so the blur's own soft edge stays off the stage.
      const cover = 1.1 * Math.max(across / width, down / height);
      Object.assign(host.style, {
        left: `${(across - width) / 2}px`,
        top: `${(down - height) / 2}px`,
        width: `${width}px`,
        height: `${height}px`,
        transform: `scale(${cover})`,
        // Before the scale, so a small blur does the work of a big one.
        filter: `blur(${width * 0.03}px) brightness(0.6)`,
      });
    };
    resize();
    return {
      update: (input) => handle.update(input),
      resize,
      destroy() {
        handle.destroy();
        holder.remove();
      },
    };
  },
};

export const GENERIC: Outpainter[] = [
  flat,
  uncrop,
  reflow,
  copies("mirror", "reflections", true),
  copies("tile", "repeats", false),
  ambient,
  none,
];
