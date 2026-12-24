/**
 * NTS favourites → every track played in them → is it on Spotify?
 *
 *   npm run nts:tracks     favourites and tracklists → data/nts/episodes.json
 *   npm run nts:spotify    each unique track         → data/nts/spotify.json
 *   npm run nts:find       each one Spotify lacks    → nts.json, the NTS picks tab
 *   npm run nts            all three
 *
 * `find` tries YouTube, Bandcamp and SoundCloud, then a web search by Claude. What
 * none of them has is listed in data/nts/review.md. nts.json is only ever added to, so deleting an
 * entry from it removes that pick for good.
 *
 * NTS serves tracklists as JSON, so there is no HTML to parse. Every step saves
 * as it goes and skips what it already has: stop one and run it again.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { z } from "zod";
import type { ResolvedTrack } from "../src/lib/adapters/types.ts";
import {
  type Candidate,
  isUpload,
  judge,
  leadArtist,
  plainTitle,
  plausible,
  trackKey,
  unsearchable,
  type Upload,
  type Verdict,
} from "./match.ts";
import { bandcampItem, curl } from "./bandcamp.ts";

const DIR = "data/nts";
const NTS = "https://www.nts.live/api/v2/shows";
// The public web key from NTS's own page: it names their project, it isn't a secret.
const NTS_KEY = "AIzaSyA4Qp5AvHC8Rev72-10-_DY614w_bxUCJU";
const FIRESTORE = "https://firestore.googleapis.com/v1/projects/nts-ios-app/databases/(default)";
// Always included, favourited or not.
const EXTRA = ["nailah-hunter/episodes/nailah-hunter-21st-december-2026"];

type Play = { artist: string; title: string; isrc?: string; duration?: number };
type Episode = { name: string; broadcast: string; tracks: Play[] };
type Track = Play & { isrcs: string[]; episodes: string[] };
type Result = Verdict & { artist: string; title: string; episodes: string[] };

function load<T>(name: string): Record<string, T> {
  const path = `${DIR}/${name}.json`;
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
}

/** Written beside and renamed over, so a stopped run can't leave half a file. */
function save(name: string, data: unknown) {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(`${DIR}/${name}.tmp`, JSON.stringify(data, null, 1));
  renameSync(`${DIR}/${name}.tmp`, `${DIR}/${name}.json`);
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

async function json(url: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${res.status} from ${new URL(url).host}${new URL(url).pathname}`);
  return res.json();
}

// ── NTS ─────────────────────────────────────────────────────────────────────

/** Newest first, as "show/episodes/episode". A favourited show has no episode. */
async function favourites(): Promise<string[]> {
  const session = await json(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${NTS_KEY}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: env("NTS_EMAIL"),
        password: env("NTS_PASSWORD"),
        returnSecureToken: true,
      }),
    },
  );
  const query = async (collection: string, field: string, values: string[], orderBy?: string) => {
    const rows = await json(`${FIRESTORE}/documents:runQuery`, {
      method: "POST",
      headers: { authorization: `Bearer ${session.idToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: collection }],
          where: {
            fieldFilter: {
              field: { fieldPath: field },
              // A list of one goes as EQUAL: that is how NTS's rules want user_devices asked.
              ...(values.length === 1
                ? { op: "EQUAL", value: { stringValue: values[0] } }
                : {
                    op: "IN",
                    value: { arrayValue: { values: values.map((v) => ({ stringValue: v })) } },
                  }),
            },
          },
          ...(orderBy && {
            orderBy: [{ field: { fieldPath: orderBy }, direction: "DESCENDING" }],
          }),
        },
      }),
    });
    return rows.flatMap((row: any) => (row.document ? [row.document.fields] : []));
  };
  // Favourites made signed out on a device stay under that device's id. The
  // site looks up at most ten ids, the account's own included.
  const devices = await query("user_devices", "firebase_user_uid", [session.localId]);
  const ids = [session.localId, ...devices.map((d: any) => d.device_id.stringValue)];
  const rows = await query(
    "favourites",
    "device_id",
    [...new Set<string>(ids)].slice(0, 10),
    "created_at",
  );
  return rows.flatMap((f: any) => {
    const [show, episode] = [f.show_alias?.stringValue, f.episode_alias?.stringValue];
    return show && episode ? [`${show}/episodes/${episode}`] : [];
  });
}

async function fetchEpisode(path: string): Promise<Episode> {
  const data = await json(`${NTS}/${path}`, { headers: { "user-agent": "Mozilla/5.0" } });
  const list = data.embeds?.tracklist;
  const rows: any[] = list?.results ?? [];
  const count = list?.metadata?.resultset?.count ?? 0;
  if (count > rows.length) throw new Error(`tracklist cut short: ${rows.length} of ${count}`);
  return {
    name: data.name,
    broadcast: data.broadcast,
    tracks: rows.map((t) => ({
      artist: t.artist ?? "",
      title: t.title ?? "",
      ...(t.isrc_id && { isrc: t.isrc_id }),
      ...(t.duration && { duration: t.duration }),
    })),
  };
}

async function tracks() {
  const paths = [...new Set([...EXTRA, ...(await favourites())])];
  const known = load<Episode>("episodes");
  // Rebuilt in favourites order, so an un-favourited episode drops out.
  const todo = paths.filter((p) => !known[p]);
  console.log(`${paths.length} episodes, ${todo.length} to fetch`);
  const flush = () =>
    save("episodes", Object.fromEntries(paths.flatMap((p) => (known[p] ? [[p, known[p]]] : []))));
  let failed = 0;
  for (let i = 0; i < todo.length; i += 5) {
    await Promise.all(
      todo.slice(i, i + 5).map(async (path) => {
        try {
          known[path] = await fetchEpisode(path);
        } catch (error) {
          failed++;
          console.warn(`  ⚠ ${path}: ${error instanceof Error ? error.message : error}`);
        }
      }),
    );
    if (i % 100 === 0) flush();
    await sleep(200);
  }
  flush();
  const all = uniqueTracks();
  const plays = Object.values(load<Episode>("episodes")).flatMap((e) => e.tracks).length;
  console.log(`${plays} plays, ${all.size} unique tracks, ${failed} episodes failed`);
  console.log(`${[...all.values()].filter((t) => t.isrcs.length).length} of them have an ISRC`);
}

/**
 * Breadth first: every episode's first track, then every second track, and so
 * on, so a run stopped early has still sampled all of them.
 */
function uniqueTracks(): Map<string, Track> {
  const episodes = Object.entries(load<Episode>("episodes"));
  const depth = Math.max(0, ...episodes.map(([, e]) => e.tracks.length));
  const out = new Map<string, Track>();
  for (let i = 0; i < depth; i++) {
    for (const [path, episode] of episodes) {
      const play = episode.tracks[i];
      const key = play && trackKey(play.artist, play.title);
      if (!key) continue;
      const track = out.get(key) ?? { ...play, isrcs: [], episodes: [] };
      if (play.isrc && !track.isrcs.includes(play.isrc)) track.isrcs.push(play.isrc);
      if (!track.episodes.includes(path)) track.episodes.push(path);
      out.set(key, track);
    }
  }
  return out;
}

// ── Spotify ─────────────────────────────────────────────────────────────────

class Wall extends Error {}

let token = { value: "", expires: 0 };

async function spotifyToken(): Promise<string> {
  if (Date.now() < token.expires) return token.value;
  const basic = Buffer.from(`${env("SPOTIFY_CLIENT_ID")}:${env("SPOTIFY_CLIENT_SECRET")}`);
  const data = await json("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { authorization: `Basic ${basic.toString("base64")}` },
    body: new URLSearchParams({ grant_type: "client_credentials" }),
  });
  token = { value: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
  return token.value;
}

// Going over Spotify's daily allowance locks the app out for a day, hierophony
// included. That happened at about 700 calls, so a run stops itself before then.
const BUDGET = Number(process.env.SPOTIFY_CALLS ?? 500);
let calls = 0;
let nextSlot = 0;
const GAP = 1000 / Number(process.env.SPOTIFY_RATE ?? 3);

async function search(q: string): Promise<Candidate[]> {
  for (let attempt = 0; ; attempt++) {
    const slot = Math.max(Date.now(), nextSlot);
    nextSlot = slot + GAP;
    await sleep(slot - Date.now());
    calls++;
    const url = `https://api.spotify.com/v1/search?${new URLSearchParams({ q, type: "track", limit: "10" })}`;
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { authorization: `Bearer ${await spotifyToken()}` },
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      if (attempt >= 4) throw error;
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    if (res.ok) {
      const items: any[] = (await res.json()).tracks?.items ?? [];
      return items.filter(Boolean).map((t) => ({
        artists: t.artists.map((a: any) => a.name),
        title: t.name,
        url: t.external_urls?.spotify,
      }));
    }
    const body = await res.text();
    if (res.status === 429) {
      // Two different things share this status: a busy half-minute, and the
      // developer account's budget being gone. Only the first is worth waiting out.
      const wait = Number(res.headers.get("retry-after") ?? 2 ** attempt);
      if (body.includes("QUOTA_EXCEEDED") || wait > 120 || attempt >= 4)
        throw new Wall(`Spotify's limit is reached (retry after ${wait}s)`);
      nextSlot = Math.max(nextSlot, Date.now() + wait * 1000);
      continue;
    }
    if (res.status < 500 || attempt >= 4)
      throw new Error(`Spotify ${res.status}: ${body.slice(0, 200)}`);
    await sleep(1000 * 2 ** attempt);
  }
}

/**
 * ISRC first: one exact call. A miss there can still be another pressing, so
 * names follow, from the narrowest search to the widest. Saying "not on Spotify"
 * of something that is there is the one mistake visitors see, so a track is
 * only missing once all of them have come back empty.
 */
async function lookup(track: Track): Promise<Verdict> {
  for (const isrc of track.isrcs) {
    const [hit] = await search(`isrc:${isrc}`);
    if (hit) return { status: "found", by: "isrc", match: hit };
  }
  const clean = (s: string) => s.replaceAll('"', " ").slice(0, 100);
  const artist = clean(leadArtist(track.artist));
  const title = clean(track.title);
  const plain = clean(plainTitle(track.title));
  const queries = [
    `artist:"${artist}" track:"${title}"`,
    `${artist} ${title}`,
    `artist:"${artist}" track:"${plain}"`,
    `${artist} ${plain}`,
    // The title alone: finds it under a spelling of the artist we don't have.
    `track:"${plain}"`,
  ];
  let maybe: Verdict | undefined;
  for (const q of new Set(queries)) {
    const verdict = judge(track, await search(q));
    if (verdict.status === "found") return verdict;
    if (verdict.status === "maybe") maybe ??= verdict;
  }
  return maybe ?? { status: "missing" };
}

async function spotify() {
  const limit = Number(process.argv[3] ?? Infinity);
  const all = uniqueTracks();
  const done = load<Result>("spotify");
  const todo = [...all].filter(([key]) => !done[key]).slice(0, limit);
  console.log(`${all.size} unique tracks, ${todo.length} to look up`);
  const queue = todo.values();
  let looked = 0;
  let stopped: unknown;
  const worker = async () => {
    for (const [key, track] of queue) {
      if (stopped || calls >= BUDGET) return;
      try {
        const { artist, title, episodes } = track;
        done[key] = { artist, title, episodes, ...(await lookup(track)) };
      } catch (error) {
        stopped ??= error;
        return;
      }
      if (++looked % 50 === 0) {
        save("spotify", done);
        console.log(`  ${looked}/${todo.length}, ${calls} calls`);
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  save("spotify", done);
  const tally: Record<string, number> = {};
  for (const r of Object.values(done)) tally[r.status] = (tally[r.status] ?? 0) + 1;
  console.log(`${looked} looked up with ${calls} calls. So far:`, tally);
  // Out of allowance is how most days end, not a failure: `find` still has work.
  if (stopped instanceof Wall) console.warn(`  ⚠ ${stopped.message}`);
  else if (stopped) throw stopped;
}

// ── Somewhere else to hear it ───────────────────────────────────────────────

type Hit = Pick<ResolvedTrack, "platform" | "embedRef" | "sourceUrl" | "duration">;
type Entry = Omit<ResolvedTrack, "face">;
type Found = {
  artist: string;
  title: string;
  on: ResolvedTrack["platform"] | "none" | "unsearchable" | "topic";
  /** Some step couldn't be asked: Bandcamp said no, or the day's money ran out. */
  again?: true;
  /** Where the web search found it, when that is nowhere this site can play. */
  elsewhere?: string;
};

const run = promisify(execFile);

async function ytdlp(...args: string[]): Promise<any[]> {
  const { stdout } = await run("yt-dlp", ["--ignore-config", "--no-warnings", "-j", ...args], {
    timeout: 60_000,
    maxBuffer: 64 * 1024 * 1024,
  });
  return stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

const upload = (d: any): Upload => ({
  title: d.title ?? "",
  by: d.channel ?? d.uploader ?? "",
  seconds: d.duration ?? undefined,
});

/** A "Topic" channel is filled by the distributor, who usually feeds Spotify too. */
const TOPIC = "topic";

async function onYoutube(track: Track): Promise<Hit | typeof TOPIC | undefined> {
  const q = `${track.artist} ${track.title}`;
  for (const d of await ytdlp("--flat-playlist", `ytsearch5:${q}`)) {
    if (!isUpload(track, upload(d))) continue;
    if (/ - Topic$/.test(d.channel ?? "")) return TOPIC;
    const sourceUrl = `https://www.youtube.com/watch?v=${d.id}`;
    // Refuses a video whose owner doesn't allow it to be embedded.
    const embed = await fetch(
      `https://www.youtube.com/oembed?${new URLSearchParams({ url: sourceUrl, format: "json" })}`,
    );
    if (embed.ok) return { platform: "youtube", embedRef: d.id, sourceUrl };
    if (embed.status === 429 || embed.status >= 500) throw new Error(`oembed ${embed.status}`);
  }
}

let bandcampOpen = true;

async function onBandcamp(track: Track): Promise<Hit | undefined> {
  if (!bandcampOpen) return;
  let results: any[];
  try {
    const answer = await curl(
      "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic",
      {
        search_text: `${track.artist} ${track.title}`,
        search_filter: "t",
        full_page: false,
        fan_id: null,
      },
    );
    results = JSON.parse(answer).auto?.results ?? [];
  } catch {
    bandcampOpen = false;
    console.warn("  ⚠ Bandcamp isn't answering, going on without it");
    return;
  }
  for (const r of results) {
    if (r.type !== "t" || !isUpload(track, { title: r.name, by: r.band_name })) continue;
    // The page says how long it is, which the clock needs; no length, no stream.
    const page = await bandcampItem(r.item_url_path).catch(() => undefined);
    if (!page?.duration) continue;
    if (!isUpload(track, { title: r.name, by: r.band_name, seconds: page.duration })) continue;
    return bandcampHit(r.item_url_path, page);
  }
}

const bandcampHit = (sourceUrl: string, page: { embedRef: string; duration?: number }): Hit => ({
  platform: "bandcamp",
  embedRef: page.embedRef,
  sourceUrl,
  duration: page.duration,
});

async function onSoundcloud(track: Track): Promise<Hit | undefined> {
  const q = `${track.artist} ${track.title}`;
  const d = (await ytdlp("--flat-playlist", `scsearch5:${q}`)).find((d) =>
    isUpload(track, upload(d)),
  );
  return d && { platform: "soundcloud", embedRef: d.webpage_url, sourceUrl: d.webpage_url };
}

// The last resort, and the only step that costs money: about 2.5 cents a track.
const WEB_BUDGET = Number(process.env.WEB_DOLLARS ?? 2);
let spent = 0;

const Answer = z.object({
  url: z.string().nullable().describe("page where this exact recording plays free, or null"),
  confidence: z.enum(["exact", "unsure", "none"]),
});

const webOpen = () => Boolean(process.env.ANTHROPIC_API_KEY) && spent < WEB_BUDGET;

async function askWeb(track: Track): Promise<string | undefined> {
  const client = new Anthropic();
  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `Find a web page where anyone can stream this recording for free: "${track.title}" by ${track.artist}. It was played on NTS radio.

Prefer Bandcamp, then YouTube, then SoundCloud, then any other site that plays it. Artist and title spellings may vary, but it must be the same recording: not a cover, another version, or a whole radio show or mix. A page that only names or sells it doesn't count. Only give a URL that appeared in your search results. Use confidence "exact" only when the result itself names this artist and title; otherwise "unsure", or "none" with a null url.`,
    },
  ];
  // A long search can pause; sending it back lets it carry on.
  for (let turn = 0; turn < 4; turn++) {
    const reply = await client.messages.parse({
      model: "claude-haiku-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: zodOutputFormat(Answer) },
      tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 3 }],
      messages,
    });
    const { input_tokens, output_tokens, server_tool_use } = reply.usage;
    // Dollars: per million tokens in and out, and per search.
    spent +=
      (input_tokens * 0.1 + output_tokens * 0.5) / 1e6 +
      (server_tool_use?.web_search_requests ?? 0) * 0.01;
    if (reply.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: reply.content });
      continue;
    }
    const answer = reply.stop_reason === "end_turn" ? reply.parsed_output : null;
    return answer?.confidence === "exact" ? (answer.url ?? undefined) : undefined;
  }
}

/** Claude says where; this goes and looks. Only a page that names the track counts. */
async function onWeb(track: Track): Promise<Hit | { elsewhere: string } | undefined> {
  const answer = await askWeb(track);
  if (!answer || !URL.canParse(answer)) return;
  const url = new URL(answer);
  if (url.protocol !== "https:") return;
  const host = url.hostname.replace(/^(www|m|music)\./, "");

  if (host.endsWith(".bandcamp.com")) {
    let at = `${url.origin}${url.pathname}`;
    let page = await bandcampItem(at).catch(() => undefined);
    const inside = page?.tracks.find((t) =>
      plausible(track, { title: t.title, by: `${page!.artist} ${page!.title}` }),
    );
    if (inside) {
      at = inside.url;
      page = await bandcampItem(at).catch(() => undefined);
    }
    const ok =
      page?.duration &&
      page.embedRef.startsWith("track=") &&
      plausible(track, { title: page.title, by: `${page.artist} ${url.hostname}` });
    return ok ? bandcampHit(at, page!) : undefined;
  }
  const id = host === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v");
  const youtube = (host === "youtube.com" || host === "youtu.be") && /^[\w-]{11}$/.test(id ?? "");
  if (youtube || host === "soundcloud.com") {
    const sourceUrl = youtube
      ? `https://www.youtube.com/watch?v=${id}`
      : `${url.origin}${url.pathname}`;
    // Both refuse here for anything that can't be embedded.
    const embed = await json(
      `https://${youtube ? "www.youtube" : "soundcloud"}.com/oembed?${new URLSearchParams({ url: sourceUrl, format: "json" })}`,
    ).catch(() => undefined);
    if (!embed || / - Topic$/.test(embed.author_name)) return;
    if (!plausible(track, { title: embed.title, by: embed.author_name })) return;
    return youtube
      ? { platform: "youtube", embedRef: id!, sourceUrl }
      : { platform: "soundcloud", embedRef: sourceUrl, sourceUrl };
  }
  return { elsewhere: answer };
}

async function find() {
  const all = uniqueTracks();
  const checked = load<Result>("spotify");
  const found = load<Found>("found");
  const saved: Entry[] = existsSync("nts.json") ? JSON.parse(readFileSync("nts.json", "utf8")) : [];
  // A pick that a later check found on Spotify after all comes off the list.
  const picks = saved.filter(({ artist, title }) => {
    const status = checked[trackKey(artist, title)]?.status;
    return !status || status === "missing";
  });
  const todo = Object.keys(checked).filter(
    (key) =>
      checked[key]!.status === "missing" && (!found[key] || found[key].again) && all.has(key),
  );
  console.log(`${todo.length} tracks to find`);
  const flush = () => {
    writeFileSync("nts.json", `${JSON.stringify(picks, null, 2)}\n`);
    save("found", found);
  };
  const queue = todo.values();
  const added = new Date().toISOString();
  let failures = 0;
  const worker = async () => {
    for (const key of queue) {
      // A block or an outage, not bad luck: leave the rest for the next run.
      if (failures >= 5) return;
      const track = all.get(key)!;
      const { artist, title } = track;
      try {
        const named = !unsearchable(artist, title);
        const first = named ? await onYoutube(track) : undefined;
        let hit = first === TOPIC ? undefined : first;
        let on: Found["on"] = !named ? "unsearchable" : first === TOPIC ? TOPIC : "none";
        const extra: Pick<Found, "again" | "elsewhere"> = {};
        if (on === "none" && !hit) {
          hit = (await onBandcamp(track)) ?? (await onSoundcloud(track));
          if (!hit && bandcampOpen && webOpen()) {
            const web = await onWeb(track);
            if (web && "elsewhere" in web) extra.elsewhere = web.elsewhere;
            else hit = web;
          } else if (!hit) extra.again = true;
        }
        if (hit) on = hit.platform;
        found[key] = { artist, title, on, ...extra };
        if (hit)
          picks.push({
            ...hit,
            title,
            artist,
            episode: `https://www.nts.live/shows/${track.episodes[0]}`,
            added,
          });
        failures = 0;
      } catch (error) {
        // Not recorded, so the next run tries it again.
        failures++;
        console.warn(`  ⚠ ${artist} — ${title}: ${String(error).slice(0, 200)}`);
      }
      flush();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  flush();
  review(checked, found);
  const tally: Record<string, number> = {};
  for (const f of Object.values(found)) tally[f.on] = (tally[f.on] ?? 0) + 1;
  console.log(`${picks.length} NTS picks. Web search: $${spent.toFixed(2)}.`, tally);
}

/** Everything a person has to settle, in one file. */
function review(checked: Record<string, Result>, found: Record<string, Found>) {
  const line = (key: string) => {
    const r = checked[key]!;
    const theirs = r.match
      ? ` ⇒ ${r.match.artists.join(", ")} — ${r.match.title} ${r.match.url}`
      : "";
    const at = found[key]?.elsewhere ? ` ⇒ ${found[key].elsewhere}` : "";
    return `- ${r.artist} — ${r.title}${theirs}${at} · https://www.nts.live/shows/${r.episodes[0]}`;
  };
  const section = (heading: string, keys: string[]) =>
    `## ${heading} (${keys.length})\n\n${keys.map(line).join("\n")}\n`;
  const on = (what: Found["on"]) =>
    Object.keys(found).filter((key) => found[key]!.on === what && checked[key]);
  writeFileSync(
    `${DIR}/review.md`,
    [
      section("Not found anywhere", on("none")),
      section("Probably on Spotify: a distributor put it on YouTube", on("topic")),
      section("No usable name to search for", on("unsearchable")),
      section(
        "Maybe on Spotify",
        Object.keys(checked).filter((key) => checked[key]!.status === "maybe"),
      ),
    ].join("\n"),
  );
}

const steps: Record<string, () => Promise<void>> = { tracks, spotify, find };
const step = steps[process.argv[2] ?? ""];
if (!step) throw new Error(`usage: nts.ts ${Object.keys(steps).join("|")}`);
await step();
