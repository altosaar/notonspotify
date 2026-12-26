/**
 * Three concentric discs, each uncovered clockwise as far as its hand has got:
 * hours 57 wide, minutes 95, seconds 122, all at 0.72, finest outermost. They are
 * sized in `cqw`, and there is no container here for that to mean, so it means
 * the window: the discs are drawn far larger than the box, which shows a slot
 * down the middle of them.
 *
 * So most of the continuation is already there and only needs uncropping, which
 * is the recommendation. The series also goes on past it (`subsecond`): one more
 * disc outside the seconds', in the same dark blues, round once a second.
 */
import { extender } from "../extend.ts";
import { GENERIC } from "../generic.ts";
import type { Outpainter } from "../types.ts";

const uncrop = GENERIC.find((method) => method.id === "uncrop")!;

const disc = extender("chromatic:subsecond", "and a sub-second disc", (sheet) => {
  const seconds = sheet.seed.querySelector(".seconds");
  if (!seconds) return;
  const { x, y, width } = sheet.rect(seconds);
  const [cx, cy] = [x + width / 2, y + width / 2];
  const [px, py] = sheet.px(cx, cy);
  // 57, 95, 122 grows by less each time; 149 takes the last step again.
  const radius = Math.max((width * 149) / 122 / 2, sheet.reach(cx, cy)) * sheet.frame.scale;
  const hole = (width / 2) * sheet.frame.scale;

  // The face is opaque black under its discs, so this can't go behind them. It
  // is a ring around them instead.
  const ring = sheet.div("front");
  ring.style.background =
    `radial-gradient(circle ${radius * Math.SQRT2}px at ${px}px ${py}px, ` +
    `rgb(25 40 60 / 96%), rgb(6 17 34 / 98%) 74%)`;
  ring.style.opacity = "0.95";
  ring.style.maskComposite = "intersect";
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let shown = -1;
  return (time) => {
    // Once a second is what someone asking for less motion is asking about, and
    // whole seconds would leave it always at nought. Uncovered, then, and still.
    const turn = still.matches ? 360 : time.progress.second * 360;
    if (turn === shown) return;
    shown = turn;
    ring.style.maskImage =
      `radial-gradient(circle at ${px}px ${py}px, transparent ${hole}px, #000 ${hole}px), ` +
      `conic-gradient(at ${px}px ${py}px, #000 ${turn}deg, transparent 0)`;
  };
});

const subsecond: Outpainter = {
  ...disc,
  mount(ctx) {
    const under = uncrop.mount(ctx);
    const over = disc.mount(ctx);
    return {
      update: over.update,
      resize: over.resize,
      destroy() {
        over.destroy();
        under.destroy();
      },
    };
  },
};

export default [subsecond];
export const recommended = "uncrop";
