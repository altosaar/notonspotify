/**
 * The tab says "updated with N new tracks" and /nts/new plays them. Both ask
 * this, so what is pinned here is what a visitor is promised by the one and
 * handed by the other.
 */
import { describe, expect, it } from "vitest";
import type { ResolvedTrack } from "./adapters/types.ts";
import { newest } from "./newest.ts";

const pick = (title: string, added?: string): ResolvedTrack => ({
  platform: "youtube",
  embedRef: title,
  title,
  artist: "someone",
  face: "eclipse",
  sourceUrl: `https://example.com/${title}`,
  ...(added ? { added } : {}),
});

const titles = (tracks: ResolvedTrack[]) => tracks.map((t) => t.title);

describe("the newest batch of NTS picks", () => {
  it("is every pick of the latest run, in the order the list has them", () => {
    const list = [
      pick("a", "2026-12-26T23:39:19.438Z"),
      pick("b", "2026-12-27T23:47:22.526Z"),
      pick("c", "2026-12-24T19:53:13Z"),
      pick("d", "2026-12-27T23:47:22.526Z"),
    ];
    const batch = newest(list);
    expect(batch.at).toBe("2026-12-27T23:47:22.526Z");
    expect(titles(batch.tracks)).toEqual(["b", "d"]);
  });

  it("can be a single pick", () => {
    const batch = newest([
      pick("a", "2026-12-26T23:39:19.438Z"),
      pick("b", "2026-12-27T23:47:22.526Z"),
    ]);
    expect(titles(batch.tracks)).toEqual(["b"]);
  });

  it("leaves out picks that do not say when they came", () => {
    const batch = newest([pick("old"), pick("new", "2026-12-27T23:47:22.526Z")]);
    expect(titles(batch.tracks)).toEqual(["new"]);
  });

  it("is nothing at all when no pick says when it came", () => {
    expect(newest([pick("a"), pick("b")])).toEqual({ at: "", tracks: [] });
    expect(newest([])).toEqual({ at: "", tracks: [] });
  });
});
