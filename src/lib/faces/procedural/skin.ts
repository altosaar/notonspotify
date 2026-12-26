/**
 * Colour, lifted from the faces that were kept.
 *
 * Every palette here is one of the mirrors' own, read off its stylesheet, and
 * all of them obey the rule those faces share without having agreed to it:
 *
 *   hour    the heaviest mark, and the brightest neutral
 *   minute  the same thing, quieter
 *   second  the accent — the only saturated colour, on the only thing that
 *           visibly moves
 *
 * Size goes the same way as colour (see `ranked`). A face that follows both can
 * be read without a word on it, which matters here: nothing procedural draws
 * writing.
 */
import type { Rng } from "./seed.ts";
import type { Rank } from "./types.ts";

export interface Palette {
  name: string;
  /** The box. */
  bg: string;
  /** A dial or a plate on it: barely off the background. */
  surface: string;
  /** Structure: empty tracks, guides, indices, rims. */
  line: string;
  hour: string;
  minute: string;
  second: string;
  /** Whether the background is dark. Adding light (`screen`) only works on one that is. */
  dark: boolean;
}

/** [palette, how often it comes up]. Dark outnumbers light about seven to one. */
const WEIGHTED: [Palette, number][] = [
  // Misbach's tokens: pendulum, metronome, isochron, eclipse, photo-phinish.
  [
    {
      name: "slate",
      bg: "#101418",
      surface: "#171d23",
      line: "#2a333c",
      hour: "#ffffff",
      minute: "#8fa0b0",
      second: "#ffb454",
      dark: true,
    },
    5,
  ],
  // Lev Miseri's black and bone (chromatic, tria, shadow), with tria's coral.
  [
    {
      name: "bone",
      bg: "#0b0b0c",
      surface: "#141416",
      line: "#2c2c2a",
      hour: "#f5f4eb",
      minute: "#a3a29c",
      second: "#ff755f",
      dark: true,
    },
    5,
  ],
  // This site's own tokens (src/styles/global.css): its black, its greys, its green.
  [
    {
      name: "site",
      bg: "#000000",
      surface: "#0c0c0c",
      line: "#262626",
      hour: "#e2e2e2",
      minute: "#9a9a96",
      second: "#24cb71",
      dark: true,
    },
    4,
  ],
  // precession.
  [
    {
      name: "deep",
      bg: "#080a0d",
      surface: "#17202a",
      line: "#262b31",
      hour: "#f5f5f5",
      minute: "#b3b3b3",
      second: "#72e7ff",
      dark: true,
    },
    3,
  ],
  // ufo-radar-ii, the trig one.
  [
    {
      name: "night",
      bg: "#0a0e17",
      surface: "#101826",
      line: "#2a4356",
      hour: "#e8fbff",
      minute: "#6fb3c7",
      second: "#ffd23f",
      dark: true,
    },
    2,
  ],
  // ufo-radar-ii-2, the scope.
  [
    {
      name: "scope",
      bg: "#000800",
      surface: "#06160a",
      line: "#1c4a26",
      hour: "#c9ffd8",
      minute: "#4f8a5c",
      second: "#3cff7a",
      dark: true,
    },
    2,
  ],
  // tria's three tips.
  [
    {
      name: "neon",
      bg: "#050505",
      surface: "#0f0f0f",
      line: "#222222",
      hour: "#ff8b67",
      minute: "#d076d5",
      second: "#83e6f3",
      dark: true,
    },
    2,
  ],
  // chromatic.
  [
    {
      name: "dusk",
      bg: "#050507",
      surface: "#0b1326",
      line: "#1c2a44",
      hour: "#ff7f89",
      minute: "#b24aba",
      second: "#5a7bff",
      dark: true,
    },
    2,
  ],
  // hand-tips-zoom's white, blue and red.
  [
    {
      name: "zoom",
      bg: "#000000",
      surface: "#0a0a0a",
      line: "#1f1f1f",
      hour: "#ffffff",
      minute: "#00a2ff",
      second: "#ff3333",
      dark: true,
    },
    2,
  ],
  // cells.
  [
    {
      name: "dish",
      bg: "#04070a",
      surface: "#08140f",
      line: "#17332a",
      hour: "#d6fff0",
      minute: "#57d9a6",
      second: "#f2ffb0",
      dark: true,
    },
    1,
  ],
  // shadow: the one mid-grey, where the ink is dark and the accent is the light.
  [
    {
      name: "grey",
      bg: "#565656",
      surface: "#5f5f5f",
      line: "#6e6e6e",
      hour: "#080808",
      minute: "#262626",
      second: "#fffef1",
      dark: false,
    },
    2,
  ],
  // bar-chart's paper, ink and signal red.
  [
    {
      name: "paper",
      bg: "#e5e1d5",
      surface: "#dcd8cb",
      line: "#aaa79e",
      hour: "#171715",
      minute: "#65635d",
      second: "#c73127",
      dark: false,
    },
    2,
  ],
];

export const PALETTES: Palette[] = WEIGHTED.map(([palette]) => palette);

/** The ones whose hour and minute are neutral, so any accent sits on them. */
const NEUTRAL = new Set(["slate", "bone", "site", "deep"]);

/**
 * An accent at a hue, in OKLCH: the lightness and chroma are fixed, so every hue
 * comes out equally vivid and none of them muddy — which picking an RGB at
 * random does not do. Browsers have drawn `oklch()` natively since 2023.
 */
export const accent = (hue: number, dark = true) =>
  dark ? `oklch(0.8 0.15 ${Math.round(hue)})` : `oklch(0.55 0.19 ${Math.round(hue)})`;

/**
 * A palette for a face. About a third of the neutral ones swap their accent for
 * one at a hue of the face's own, which is where a few hundred faces get more
 * than twelve colourways from.
 */
export function pickPalette(rng: Rng): Palette {
  const palette = rng.weighted(WEIGHTED);
  if (!NEUTRAL.has(palette.name) || !rng.chance(0.35)) return palette;
  const hue = rng.int(0, 359);
  return { ...palette, name: `${palette.name}+${hue}`, second: accent(hue, palette.dark) };
}

export const RANKS: readonly Rank[] = ["hour", "minute", "second"];

/**
 * A size for each rank: the hour's is `base`, and each rank after it is that
 * much smaller. The kept faces sit between about 1.4 (tria's strokes, isochron's
 * dots) and 2 (osculated's discs, each half the last).
 */
export function ranked(base: number, ratio: number): Record<Rank, number> {
  return { hour: base, minute: base / ratio, second: base / (ratio * ratio) };
}
