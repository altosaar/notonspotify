/**
 * Concentric tracks 8 wide and 18 apart, seconds at 52, minutes at 70, hours at
 * 88, each filled as far as its unit has got, around a dark moon. The units run
 * out at the hour; the spacing doesn't.
 *
 * So the tracks go on outward at the same pitch, and empty, there being no
 * larger unit to fill them: evenly (`tracks`), or fainter the further out they
 * are, as the same ink spread round a longer ring (`fade`).
 */
import { extender, series, type Sheet } from "../extend.ts";
import { el } from "../frame.ts";

function tracks(sheet: Sheet, opacity: (r: number) => number) {
  sheet.div("back").style.background = "#101418";
  const svg = sheet.svg("front");
  for (const r of series(106, (r) => r + 18, sheet.reach(100, 100) + 4)) {
    svg.append(
      el("circle", {
        cx: 100,
        cy: 100,
        r,
        fill: "none",
        stroke: "#1c232b",
        "stroke-width": 8,
        opacity: opacity(r),
      }),
    );
  }
}

export default [
  extender("eclipse:tracks", "more empty tracks", (sheet) => tracks(sheet, () => 1)),
  extender("eclipse:fade", "tracks, fading out", (sheet) => tracks(sheet, (r) => 88 / r)),
];
