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
  env: { GITHUB_TOKEN?: string };
}

export async function onRequestPost({ request, env }: Context): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  const pick = picks.find((p) => p.sourceUrl === body?.url);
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
        "Someone flagged this NTS pick: it may be on Spotify, or be the wrong track.",
        "",
        `- Plays: <${pick.sourceUrl}>`,
        `- Search Spotify: <https://open.spotify.com/search/${search}>`,
        `- Heard in: <${pick.episode}>`,
        "",
        "Add the `remove` label to take it off the site, or close this to keep it.",
      ].join("\n"),
    }),
  });
  return made.ok
    ? new Response("flagged", { status: 201 })
    : new Response("github said no", { status: 502 });
}
