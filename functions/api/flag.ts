/**
 * POST /api/flag {"url"} → an issue on the repository, for a person to look at.
 *
 * Open to anyone, so it takes nothing but the address of a track that is on the
 * list, and opens one issue per track ever: the most a script can do here is
 * flag every pick once. GITHUB_TOKEN is a fine-grained token that can write
 * issues on this one repository and nothing else.
 */
import picks from "../../nts.json";

const ISSUES = "https://api.github.com/repos/altosaar/notonspotify/issues";

interface Context {
  request: Request;
  env: { GITHUB_TOKEN?: string; ASSETS?: { fetch(url: string): Promise<Response> } };
}

interface Listed {
  sourceUrl: string;
  artist: string;
  title: string;
  episode?: string;
}

/**
 * A track from Jaan's selection, by its address. That list is tracks.yaml, which
 * only becomes JSON in the build, so there is nothing here to import: it is read
 * off the front page instead, where the build inlines it for the player. That is
 * also exactly the list a visitor could have been looking at.
 */
async function selected({ request, env }: Context, url: unknown): Promise<Listed | undefined> {
  if (typeof url !== "string" || !env.ASSETS) return undefined;
  const page = await env.ASSETS.fetch(new URL("/", request.url).href).catch(() => null);
  if (!page?.ok) return undefined;
  const json = /<script id="playlist" type="application\/json">(.*?)<\/script>/s.exec(
    await page.text(),
  )?.[1];
  if (!json) return undefined;
  try {
    return (JSON.parse(json) as Listed[]).find((track) => track.sourceUrl === url);
  } catch {
    return undefined;
  }
}

export async function onRequestPost(context: Context): Promise<Response> {
  const { request, env } = context;
  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  const pick: Listed | undefined =
    picks.find((p) => p.sourceUrl === body?.url) ?? (await selected(context, body?.url));
  if (!pick) return new Response("not on the list", { status: 404 });
  if (!env.GITHUB_TOKEN) return new Response("not set up", { status: 503 });

  const headers = {
    authorization: `Bearer ${env.GITHUB_TOKEN}`,
    accept: "application/vnd.github+json",
    "user-agent": "notonspotify",
  };
  // Closed ones count too: a track somebody has already judged stays judged.
  const seen = await fetch(`${ISSUES}?labels=flagged&state=all&per_page=100`, { headers });
  if (!seen.ok) return new Response("github said no", { status: 502 });
  const issues = (await seen.json()) as { body: string | null }[];
  if (issues.some((issue) => issue.body?.includes(`<${pick.sourceUrl}>`)))
    return new Response("already flagged");

  const search = encodeURIComponent(`${pick.artist} ${pick.title}`);
  const made = await fetch(ISSUES, {
    method: "POST",
    headers,
    body: JSON.stringify({
      title: `Flagged: ${pick.artist} — ${pick.title}`,
      labels: ["flagged"],
      body: [
        `Someone flagged this ${pick.episode ? "NTS pick" : "track in Jaan's selection"}: it may be on Spotify, or be the wrong track.`,
        "",
        `- Plays: <${pick.sourceUrl}>`,
        `- Search Spotify: <https://open.spotify.com/search/${search}>`,
        ...(pick.episode ? [`- Heard in: <${pick.episode}>`] : []),
        "",
        // The `remove` label edits nts.json and nothing else.
        pick.episode
          ? "Add the `remove` label to take it off the site, or close this to keep it."
          : "Take it out of `tracks.yaml` to remove it from the site, or close this to keep it.",
      ].join("\n"),
    }),
  });
  return made.ok
    ? new Response("flagged", { status: 201 })
    : new Response("github said no", { status: 502 });
}
