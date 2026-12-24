import { expect, test } from "vitest";
import {
  fold,
  isUpload,
  judge,
  leadArtist,
  plainTitle,
  plausible,
  trackKey,
  unsearchable,
} from "./match.ts";

const on = (artists: string[], title: string) => [{ artists, title, url: "" }];

test.each([
  ["Gas", "Pop 2", ["GAS"], "Pop 2", "found"],
  ["Fennesz", "Seven Stars", ["Fennesz"], "Seven Stars - 2011 Remaster", "found"],
  ["Matthew Mallinger, Carlos Nino", "Morning", ["Carlos Niño"], "Morning", "found"],
  ["Mala", "Alicia (feat. Someone)", ["Mala"], "Alicia", "found"],
  ["高橋", "夢", ["高橋"], "夢", "found"],
  // The song is there, but not the version that was played.
  ["Coki", "Ruff Lovin (Mala Remix)", ["Coki"], "Ruff Lovin", "maybe"],
  ["Coki", "Ruff Lovin", ["Coki"], "Ruff Lovin - Live", "maybe"],
  // Same words in another order, or one half written in another script.
  ["Strategy", "Super Final Zen", ["Strategy"], "Final Super Zen", "maybe"],
  ["Haruomi Hosono", "Air-Condition", ["Haruomi Hosono"], "エア・コン - 2019 Remastering", "maybe"],
  ["Paraguna Group", "Piece I", ["藤枝守", "パラグナ・グループ"], "Piece I", "maybe"],
  ["Paraguna Group", "Piece I", ["藤枝守", "パラグナ・グループ"], "Piece IV", "missing"],
  ["Gas", "Pop 2", ["The Kinks"], "Pop 2", "missing"],
  ["Gas", "Pop 2", ["GAS"], "Pop 3", "missing"],
])("%s — %s against %s — %s is %s", (artist, title, artists, theirs, status) => {
  expect(judge({ artist, title }, on(artists, theirs)).status).toBe(status);
});

test("a later exact match beats an earlier wrong version", () => {
  const got = [...on(["Mala"], "Alicia (Dub)"), ...on(["Mala"], "Alicia")];
  expect(judge({ artist: "Mala", title: "Alicia" }, got).status).toBe("found");
});

test("names fold across accents and scripts, and an empty half has no key", () => {
  expect(fold("Yıldırım & Møller")).toBe("yildirim and moller");
  expect(trackKey("Mala", " ")).toBe("");
});

const lara = { artist: "Jennifer Lara", title: "Lonely Christmas", duration: 200 };
test.each([
  [lara, "𝐽𝑒𝑛𝑛𝑖𝑓𝑒𝑟 𝐿𝑎𝑟𝑎 - 𝐿𝑜𝑛𝑒𝑙𝑦 𝐶ℎ𝑟𝑖𝑠𝑡𝑚𝑎𝑠", "Roots", 367, true],
  [lara, "Lonely Christmas", "Jennifer Lara - Topic", 210, true],
  [lara, "Lonely Christmas", "Rea Garvey", 210, false],
  [lara, "Jennifer Lara - Lonely Christmas (Live)", "x", 210, false],
  [lara, "Jennifer Lara - Lonely Christmas", "x", 2400, false], // an album or a mix
  [lara, "Jennifer Lara - Lonely Christmas", "x", 30, false], // a preview
  [lara, "Jennifer Lara - Consider Me", "x", 210, false],
  [{ artist: "Mala", title: "Mala" }, "Mala - Alicia", "x", 210, false],
  [{ artist: "Coki", title: "Ruff (Mala Remix)" }, "Coki - Ruff", "x", 210, false],
  [{ artist: "Coki", title: "Ruff (Mala Remix)" }, "Coki - Ruff (Mala Remix)", "x", 210, true],
  [{ artist: "Arca", title: "Intro" }, "Arca x Rosalia KLK DJ Dave Intro 98bpm", "x", 210, false],
  [{ artist: "SEES", title: "Caprice" }, "Sees - Caprice [DDS080]", "x", 210, true],
])("%o: upload %s by %s, %ds, is %s", (want, title, by, seconds, ok) => {
  expect(isUpload(want, { title, by, seconds })).toBe(ok);
});

test("names that match anything are left for a person", () => {
  expect(unsearchable("Unknown Artist", "Sad Accordion")).toBe(true);
  expect(unsearchable("Marcyant", "A1")).toBe(true);
  expect(unsearchable("Gas", "Pop 2")).toBe(false);
});

test("a title is also searched for without its extras", () => {
  expect(plainTitle("For Real (Vocal)")).toBe("For Real");
  expect(plainTitle("(Untitled)")).toBe("(Untitled)");
  const got = on(["Flowers"], "For Real");
  expect(judge({ artist: "Flowers", title: "For Real (Vocal)" }, got).status).toBe("found");
});

test("several artists are searched for by the first", () => {
  expect(leadArtist("The East Flatbush Project, DeS")).toBe("The East Flatbush Project");
  expect(leadArtist("Phil Cohran and Legacy")).toBe("Phil Cohran");
  const got = on(["Kelan Phil Cohran & Legacy"], "White Nile");
  const want = { artist: "Phil Cohran and Legacy", title: "White Nile" };
  expect(judge(want, got).status).toBe("found");
});

test("a vouched-for page may spell the artist differently, but not name another song", () => {
  const want = { artist: "Woubshet Fisseha", title: "Derso Menafeqe" };
  expect(plausible(want, { title: "Wubshet Fisseha - Derso Menafeqé", by: "Mirkuzz" })).toBe(true);
  expect(plausible(want, { title: "Wubshet Fisseha - Tizita", by: "Mirkuzz" })).toBe(false);
  expect(plausible(want, { title: "Derso Menafeqe", by: "Somebody Else" })).toBe(false);
});
