import type { ResolvedTrack } from "./adapters/types.ts";

/**
 * The newest batch of NTS picks. One run gives all of its finds the same
 * `added`, so the latest one on the list names every track that run found.
 *
 * Asked twice at build time: by the tab, to say how many came and when, and by
 * /nts/new, to play those alone. One answer for both, so the count in the tab
 * and the list behind it cannot come apart.
 */
export function newest(tracks: ResolvedTrack[]): { at: string; tracks: ResolvedTrack[] } {
  const at = tracks.reduce((last, t) => ((t.added ?? "") > last ? t.added! : last), "");
  return { at, tracks: at ? tracks.filter((t) => t.added === at) : [] };
}
