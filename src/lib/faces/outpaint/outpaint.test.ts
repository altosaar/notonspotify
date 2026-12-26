/**
 * Every way of filling the room, on every face the site uses: it goes up, runs,
 * is resized, and comes down leaving nothing behind. What it looks like is for
 * [ and ] on the dev server; this is what can be known without looking.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MIRRORED } from "../clocksdev/index.ts";
import { stripped } from "../clocksdev/plain.ts";
import { ELIGIBLE_NAMES, stripOf } from "../eligible.ts";
import type { Face } from "../kit.ts";
import { chosenFor, methodsFor, outpaint, recommendedFor } from "./index.ts";

// happy-dom lays nothing out, so everything measures nought and every method
// would take the easy way. These are a desktop's numbers, near enough, and the
// stage's change when the window is "resized".
let wide = 2520;
let resized: (() => void)[] = [];
let watching = 0;
const real = Element.prototype.getBoundingClientRect;

beforeAll(() => {
  Element.prototype.getBoundingClientRect = function () {
    if (this.classList.contains("mirror")) return new DOMRect(0, 48, wide, 949);
    if (this.parentElement?.classList.contains("ticks")) {
      return new DOMRect(1000 + 8 * [...this.parentElement.children].indexOf(this), 200, 6, 40);
    }
    return new DOMRect((wide - 560) / 2, 72, 560, 925);
  };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private callback: () => void) {}
      observe() {
        if (!resized.includes(this.callback)) resized.push(this.callback);
        watching = resized.length;
      }
      disconnect() {
        resized = resized.filter((callback) => callback !== this.callback);
        watching = resized.length;
      }
    },
  );
});
afterAll(() => {
  Element.prototype.getBoundingClientRect = real;
  vi.unstubAllGlobals();
});

/** Counts what is up, so that what is left up can be seen. */
let up = 0;
const counted = (face: Face): Face => ({
  name: face.name,
  mount(host, initial) {
    const handle = face.mount(host, initial);
    up++;
    return {
      ...handle,
      destroy() {
        up--;
        handle.destroy();
      },
    };
  },
});

const words = (stage: Element, seed: Element) =>
  [...stage.children]
    .filter((child) => child !== seed)
    .flatMap((child) => [...child.querySelectorAll("*:not(style)")])
    .flatMap((element) => [...element.childNodes])
    .filter((node) => node.nodeType === 3 && node.nodeValue?.trim())
    .map((node) => node.nodeValue);

describe("outpainting", () => {
  for (const name of ELIGIBLE_NAMES) {
    const face = counted(
      stripped(
        MIRRORED.find((f) => f.name === name)!,
        () => stripOf(name),
      ),
    );
    for (const { id } of methodsFor(name)) {
      it(`${name} wears ${id}`, () => {
        wide = 2520;
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const stage = document.createElement("div");
        stage.className = "mirror";
        document.body.append(stage);
        const start = { elapsed: 0, hours: 5.3 };
        const handle = face.mount(stage, start);
        const before = handle.root.style.cssText;
        const around = outpaint(stage, handle.root, face, start, id);

        // Not quietly swapped for nothing, which is what happens if it throws.
        expect(warn).not.toHaveBeenCalled();
        expect(around.id).toBe(id);

        for (const elapsed of [0.5, 59.999, 60, 125.5, 3600]) {
          handle.update({ elapsed, hours: 5.3 });
          around.update({ elapsed, hours: 5.3 });
        }
        for (const width of [1200, 390]) {
          wide = width;
          for (const callback of resized) callback();
          around.update({ elapsed: 200, hours: 5.3 });
        }
        expect(stage.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
        // A copy may keep the writing its face keeps. A drawing has none.
        if (id.includes(":") || stripOf(name) === "all") {
          expect(words(stage, handle.root)).toEqual([]);
        }

        around.destroy();
        expect([...stage.children]).toEqual([handle.root]);
        expect(handle.root.style.cssText).toBe(before);
        expect(watching).toBe(0);
        handle.destroy();
        expect(up).toBe(0);
        stage.remove();
        warn.mockRestore();
      });
    }

    it(`${name} is recommended something it has`, () => {
      const ids = methodsFor(name).map((method) => method.id);
      expect(ids).toContain(recommendedFor(name));
      expect(new Set(ids).size).toBe(ids.length);
    });
  }

  it("takes an id it doesn't know for none at all", () => {
    expect(chosenFor("cd-tria", "tria:no-such-thing")).toBe(recommendedFor("cd-tria"));
    expect(chosenFor("cd-tria", "shadow:table")).toBe(recommendedFor("cd-tria"));
    expect(chosenFor("cd-tria", "mirror")).toBe("mirror");
  });

  it("gives a face nobody has read its own background", () => {
    expect(recommendedFor("cd-gemma")).toBe("flat");
  });

  it("leaves the clock up when a method throws", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const stage = document.createElement("div");
    stage.className = "mirror";
    const face = MIRRORED.find((f) => f.name === "cd-tria")!;
    const start = { elapsed: 0, hours: 0 };
    const handle = face.mount(stage, start);
    const broken = {
      name: face.name,
      mount() {
        throw new Error("no more of these");
      },
    };
    const around = outpaint(stage, handle.root, broken, start, "mirror");
    expect(around.id).toBe("none");
    expect(warn).toHaveBeenCalled();
    expect([...stage.children]).toEqual([handle.root]);
    around.destroy();
    handle.destroy();
    warn.mockRestore();
  });
});
