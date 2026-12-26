/**
 * Which continuations a face has, which one it wears, and putting it on.
 *
 * A module in ./faces named after the mirror's slug adds methods to that face.
 * The first one listed is the recommendation, unless the module says otherwise.
 * `faces.json` can overrule either.
 */
import { clockTime } from "../clocksdev/time.ts";
import manifest from "../clocksdev/manifest.json";
import { mirrorName } from "../clocksdev/names.ts";
import { outpaintOf } from "../eligible.ts";
import type { Face, FaceInput } from "../kit.ts";
import { measure, shapeOf } from "./frame.ts";
import { GENERIC } from "./generic.ts";
import type { Entry, Outpainter, Painted } from "./types.ts";

interface Module {
  default: Outpainter[];
  recommended?: string;
}
const modules = import.meta.glob<Module>("./faces/*.ts", { eager: true });
const entries = new Map((manifest as Entry[]).map((entry) => [mirrorName(entry.slug), entry]));
const moduleFor = (name: string) => modules[`./faces/${entries.get(name)?.slug}.ts`];

/** Every method a face can wear, its own first. */
export const methodsFor = (name: string): Outpainter[] => [
  ...(moduleFor(name)?.default ?? []),
  ...GENERIC,
];

export function recommendedFor(name: string): string {
  const module = moduleFor(name);
  return module?.recommended ?? module?.default[0]?.id ?? "flat";
}

/** An id that means nothing here, from a stale file or a mistyped address, is
 *  as good as none. */
export function chosenFor(name: string, id: string | undefined = outpaintOf(name)): string {
  return methodsFor(name).some((method) => method.id === id) ? id! : recommendedFor(name);
}

export interface Outpainted {
  /** What it ended up wearing, which is `none` if the one asked for threw. */
  id: string;
  update(input: FaceInput): void;
  destroy(): void;
}

/**
 * Continue a mounted face over the stage it is in. Mounted after the face,
 * always: the geometry is read off what the browser made of it.
 */
export function outpaint(
  stage: HTMLElement,
  seed: HTMLElement,
  face: Face,
  initial: FaceInput,
  id = chosenFor(face.name),
): Outpainted {
  let method = methodsFor(face.name).find((m) => m.id === id) ?? GENERIC.at(-1)!;
  const context = {
    stage,
    seed,
    face,
    entry: entries.get(face.name),
    initial,
    frame: () => measure(stage, seed),
  };
  const before = seed.style.cssText;
  let painted: Painted;
  try {
    painted = method.mount(context);
  } catch (error) {
    // The clock is what matters and it is already up. Better that on its own
    // than in half a surround.
    console.warn(`outpaint ${method.id} failed on ${face.name}, leaving it bare`, error);
    seed.style.cssText = before;
    for (const child of [...stage.children]) if (child !== seed) child.remove();
    method = GENERIC.find((m) => m.id === "none")!;
    painted = method.mount(context);
  }

  let last = initial;
  const update = (input: FaceInput) => {
    last = input;
    painted.update(input, clockTime(input));
  };

  // Before anything measures the page again, which would settle the styles of what
  // was just built. A transition on something half set up would start from nowhere
  // and trail the face's own by a second.
  update(initial);

  // Drawn again when the room changes, not every frame. The observer reports
  // once on being attached as well, and by then there is usually nothing new.
  let shape = shapeOf(stage, seed);
  const observer = new ResizeObserver(() => {
    const now = shapeOf(stage, seed);
    if (now === shape) return;
    shape = now;
    painted.resize();
    // Nothing else would fill in a paused clock: its loop isn't running.
    update(last);
  });
  observer.observe(stage);
  observer.observe(seed);

  return {
    id: method.id,
    update,
    destroy() {
      observer.disconnect();
      painted.destroy();
    },
  };
}
