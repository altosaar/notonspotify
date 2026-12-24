/**
 * Bandcamp's pages and search, for the build and for scripts/nts.ts.
 *
 * Through curl, under curl's own name: Bandcamp answers that, and serves Node's
 * fetch a challenge page instead. If it ever challenges this too, that is a no.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export async function curl(url: string, body?: unknown): Promise<string> {
  const post = body ? ["-H", "content-type: application/json", "-d", JSON.stringify(body)] : [];
  const { stdout } = await run(
    "curl",
    ["-sSfL", "--proto", "=https", "--proto-redir", "=https", "-m", "30", ...post, "--", url],
    { maxBuffer: 32 * 1024 * 1024 },
  );
  if (stdout.includes("<title>Client Challenge</title>")) throw new Error("Bandcamp said no");
  return stdout;
}

/** "P00H56M06S" → 3366. */
function isoSeconds(iso = ""): number {
  const m = iso.match(/^P(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

export interface BandcampItem {
  /** What the embed plays: "album=123" or "track=456". */
  embedRef: string;
  title: string;
  artist: string;
  /** Seconds the embed plays for: all of an album. */
  duration?: number;
  /** An album's tracks. Empty for a track. */
  tracks: { title: string; url: string }[];
}

/** An album or track page, read from its item-id tag and its schema.org block. */
export async function bandcampItem(url: string): Promise<BandcampItem> {
  const html = await curl(url);
  const props = html.match(/<meta[^>]+name="bc-page-properties"[^>]+content="([^"]+)"/i)?.[1];
  const id = JSON.parse((props ?? "{}").replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
  if (!id.item_id || !/^[at]$/.test(id.item_type)) throw new Error(`no Bandcamp item on ${url}`);

  const block = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  const data = JSON.parse(block ?? "{}");
  const items: any[] = (data.track?.itemListElement ?? []).map((entry: any) => entry.item ?? {});
  const duration = data.duration
    ? isoSeconds(data.duration)
    : items.reduce((sum, item) => sum + isoSeconds(item.duration), 0);
  return {
    embedRef: `${id.item_type === "a" ? "album" : "track"}=${id.item_id}`,
    title: data.name ?? "",
    artist: data.byArtist?.name ?? "",
    ...(duration > 0 && { duration }),
    tracks: items.flatMap((item) =>
      item.name && item["@id"] ? [{ title: item.name, url: item["@id"] }] : [],
    ),
  };
}
