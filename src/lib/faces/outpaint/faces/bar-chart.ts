/**
 * A register printed on cream paper: a rule under the heading, three rows with a
 * rule between them, a rule above the foot. Each row is a scale of ticks, 24
 * hours, 60 minutes, 60 seconds, tall and inked if `index < now` and short and
 * grey if not, with every fifth a little taller on the finer two.
 *
 * So the paper goes on, the rules go on across it, and the scales go on at their
 * own pitch. The face's test settles the ink: every tick left of the card is
 * below nought and has been, every one to the right is still to come (`ticks`).
 * `rules` is the paper and the rules alone. Sizes here follow the window, so
 * they are read off the card, not repeated.
 */
import { around, extender, type Sheet } from "../extend.ts";
import { el } from "../frame.ts";

const INK = "#171715";

function register(sheet: Sheet) {
  const { frame, seed } = sheet;
  const card = seed.querySelector(".clock");
  if (!card) return;
  const edge = sheet.rect(card);
  // One CSS pixel, which is what the rules are measured in.
  const px = 1 / frame.scale;
  const svg = sheet.svg("front");
  // In front, because the card is shorter than its box, and what shows under it
  // is the colour clocks.dev would have put round it.
  svg.append(el("path", { d: around(frame, edge), fill: "#e5e1d5", "fill-rule": "evenodd" }));

  const [left, right] = [edge.x, edge.x + edge.width];
  const rule = (y: number, thickness: number) => {
    const height = thickness * px;
    const bar = { y, height, fill: INK };
    svg.append(
      el("rect", { x: frame.x, width: Math.max(0, left - frame.x), ...bar }),
      el("rect", { x: right, width: Math.max(0, frame.x + frame.width - right), ...bar }),
    );
  };
  const bottom = (element: Element) => {
    const { y, height } = sheet.rect(element);
    return y + height;
  };
  for (const head of card.querySelectorAll("header")) rule(bottom(head) - 2 * px, 2);
  for (const row of card.querySelectorAll("section:not(:last-child)")) rule(bottom(row) - px, 1);
  for (const foot of card.querySelectorAll("footer")) rule(sheet.rect(foot).y, 2);
  return { card, svg, left, right };
}

const ticks = extender("bar-chart:ticks", "scales run on", (sheet) => {
  const drawn = register(sheet);
  if (!drawn) return;
  const { card, svg, left, right } = drawn;
  const { frame } = sheet;
  for (const row of card.querySelectorAll(".ticks")) {
    const [first, second] = [row.children[0], row.children[1]].map((t) => t && sheet.rect(t));
    if (!first || !second) continue;
    const box = sheet.rect(row);
    const pitch = second.x - first.x;
    if (!(pitch > 0)) continue;
    const hours = row.classList.contains("hours");
    let [past, future] = ["", ""];
    const tick = (i: number, share: number) => {
      const height = box.height * share;
      const y = box.y + box.height - height;
      return `M${first.x + i * pitch} ${y}h${first.width}v${height}h${-first.width}z`;
    };
    const from = Math.floor((frame.x - first.x) / pitch);
    const to = Math.ceil((frame.x + frame.width - first.x) / pitch);
    for (let i = from; i <= to; i++) {
      const x = first.x + i * pitch;
      if (x + first.width < left) past += tick(i, 1);
      else if (x > right) future += tick(i, !hours && i % 5 === 0 ? 0.78 : 0.58);
    }
    svg.append(
      el("path", { d: past, fill: hours ? "#c73127" : INK }),
      el("path", { d: future, fill: "#aaa79e" }),
    );
  }
});

const rules = extender("bar-chart:rules", "paper and rules", (sheet) => {
  register(sheet);
});

export default [ticks, rules];
