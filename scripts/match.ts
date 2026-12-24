/** Is this search result the track that was played? Pure, so it can be tested. */

export type Candidate = { artists: string[]; title: string; url: string };
export type Verdict = {
  /** maybe: probably the song, but another version, spelling or script. For a person to settle. */
  status: "found" | "maybe" | "missing";
  by?: "isrc" | "name";
  match?: Candidate;
};

// Letters NFKD leaves whole.
const LETTERS: Record<string, string> = {
  ı: "i",
  ø: "o",
  đ: "d",
  ð: "d",
  þ: "th",
  ł: "l",
  ß: "ss",
  æ: "ae",
  œ: "oe",
  ŋ: "ng",
};

/** Any script survives this, so Japanese and Arabic names still compare. */
export function fold(s: string): string {
  return s
    .normalize("NFKD") // first: it turns "𝐿𝑎𝑟𝑎" into letters that still need lowercasing
    .toLowerCase()
    .replace(/[ıøđðþłßæœŋ]/g, (c) => LETTERS[c]!)
    .replace(/\p{M}/gu, "")
    .replace(/['’‘`´]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Empty when either half is: a track with no name can't be looked up. */
export function trackKey(artist: string, title: string): string {
  const [a, t] = [fold(artist), fold(title)];
  return a && t ? `${a} | ${t}` : "";
}

const CREDIT = /[([]?\b(?:feat|ft|featuring)\b\.?[^)\]]*[)\]]?/gi;
const BRACKETS = /\([^)]*\)|\[[^\]]*\]/g;
const DASH = /\s[-–—]\s.*$/;
const VERSION =
  /\b(remix|rmx|mix|edit|dub|live|version|instrumental|acoustic|demo|rework|vip|cover|karaoke)\b/i;

/** The song's name without what catalogues bolt on: "(2011 Remaster)", "- Live". */
const core = (title: string) => fold(title.replace(BRACKETS, " ").replace(DASH, "")) || fold(title);

/** Which version this is, or "" for the plain one. */
function version(title: string): string {
  const extra = [...(title.match(BRACKETS) ?? []), title.match(DASH)?.[0] ?? ""];
  return extra
    .filter((s) => VERSION.test(s))
    .map(fold)
    .join(" ")
    .replace(/\b(original|album|single|mix|version|edit|remastered|remaster)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function artistMatch(want: string, got: string[]): "same" | "partial" | "no" {
  const split = (s: string) =>
    s
      .split(/,|&|\+|\/|\bx\b|\band\b|\bwith\b|\bvs\.?|\bfeat\.?|\bft\.?/i)
      .map(fold)
      .filter(Boolean);
  const wanted = new Set([fold(want), ...split(want)]);
  const given = [...got.map(fold), ...got.flatMap(split)];
  if (given.some((name) => wanted.has(name))) return "same";
  const words = new Set([...wanted].flatMap((w) => w.split(" ")).filter((w) => w.length > 2));
  return given.some((name) => name.split(" ").some((w) => words.has(w))) ? "partial" : "no";
}

/** One name in Latin letters and the other not: a translation can't be ruled out. */
const scriptsDiffer = (a: string, b: string) => /[a-z]/.test(core(a)) !== /[a-z]/.test(core(b));

/** Most of the words in common, in any order: "Super Final Zen", "Final Super Zen". */
function wordsOverlap(a: string, b: string): boolean {
  const [x, y] = [new Set(core(a).split(" ")), new Set(core(b).split(" "))];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / (x.size + y.size - shared) >= 0.6;
}

export function judge(want: { artist: string; title: string }, got: Candidate[]): Verdict {
  let maybe: Candidate | undefined;
  const title = want.title.replace(CREDIT, " ");
  for (const candidate of got) {
    const theirs = candidate.title.replace(CREDIT, " ");
    const exact = fold(theirs) === fold(title);
    const sameSong = exact || core(theirs) === core(title);
    const artist = artistMatch(want.artist, candidate.artists);
    if (artist === "same" && (exact || (sameSong && version(theirs) === version(title))))
      return { status: "found", by: "name", match: candidate };
    const close = sameSong
      ? artist !== "no" || candidate.artists.every((name) => scriptsDiffer(want.artist, name))
      : artist === "same" && (wordsOverlap(theirs, title) || scriptsDiffer(theirs, title));
    if (close) maybe ??= candidate;
  }
  return maybe ? { status: "maybe", by: "name", match: maybe } : { status: "missing" };
}

/** "Coki, Mala" → "Coki". Only for searching, where too short beats too long. */
export const leadArtist = (artist: string): string =>
  artist.split(/,|&|\s(?:and|with|x|feat\.?|ft\.?)\s/i)[0]!.trim() || artist;

/** "For Real (Vocal)" → "For Real", which may be all Spotify calls it. */
export const plainTitle = (title: string): string =>
  title.replace(BRACKETS, " ").replace(DASH, "").replace(/\s+/g, " ").trim() || title;

/** Names that would match anything: nothing to search for, so a person decides. */
export function unsearchable(artist: string, title: string): boolean {
  return (
    /^(unknown|unknown artist|various|various artists|va|id)$/.test(fold(artist)) ||
    /^(untitled|unreleased|unknown|id|track|[a-d]?\d{1,2})( unreleased)?$/.test(fold(title))
  );
}

export type Upload = { title: string; by: string; seconds?: number };

/**
 * Is this upload the track? Stricter than `judge`, because uploads are titled by
 * anyone: every word of the title, a credited artist by full name, the same
 * version, and a length that could hold what was played without being the album.
 */
export function isUpload(
  want: { artist: string; title: string; duration?: number },
  got: Upload,
): boolean {
  const has = (text: string, phrase: string) => ` ${text} `.includes(` ${phrase} `);
  const title = fold(want.title.replace(CREDIT, " "));
  const theirs = fold(got.title);
  const names = [want.artist, ...want.artist.split(/,|&|\+|\/|\bfeat\.?|\bft\.?/i)]
    .map(fold)
    .filter((n) => n.length > 1);
  const artist = names.find((n) => has(theirs, n) || has(fold(got.by), n));
  if (!artist) return false;
  // Take the artist out first, or a self-titled track matches all their uploads.
  const rest = has(theirs, artist) ? ` ${theirs} `.replace(` ${artist} `, " ").trim() : theirs;
  if (
    !has(rest, title) &&
    !(core(want.title).includes(" ") && has(rest, core(want.title)) && !version(want.title))
  )
    return false;
  const extra = ` ${rest} `.replace(` ${title} `, " ");
  const OTHER =
    /\b(remix|rmx|edit|dub|live|instrumental|acoustic|demo|rework|cover|karaoke|reaction|tutorial|lesson|slowed|sped|nightcore|full album|mixtape|megamix|teaser|trailer|preview|snippet)\b/;
  if (OTHER.test(extra) && !OTHER.test(title)) return false;
  // One word turns up in plenty of other songs' names: allow little else beside it.
  if (!title.includes(" ")) {
    const plain = fold(got.title.replace(BRACKETS, " "));
    const others = ` ${plain} `.replace(` ${artist} `, " ").replace(` ${title} `, " ").trim();
    if (others.split(" ").filter(Boolean).length > 2) return false;
  }
  // `duration` is how long the show played it for, so the whole can run longer.
  if (got.seconds && want.duration) {
    if (got.seconds < want.duration * 0.75) return false;
    if (got.seconds > Math.max(want.duration * 3, want.duration + 420)) return false;
  }
  return !(got.seconds && (got.seconds < 40 || got.seconds > 3600));
}

/**
 * A looser look at a page somebody has already said is the track: most of the
 * title's words are there, and one word of the artist's name. It allows for
 * "Wubshet Fisseha" where NTS wrote "Woubshet", which `isUpload` does not.
 */
export function plausible(want: { artist: string; title: string }, got: Upload): boolean {
  const theirs = new Set(fold(`${got.title} ${got.by}`).split(" "));
  const title = fold(plainTitle(want.title)).split(" ");
  const artist = fold(want.artist)
    .split(" ")
    .filter((w) => w.length > 2 || !/[a-z]/.test(w));
  const shared = title.filter((w) => theirs.has(w)).length / title.length;
  return shared >= 0.6 && (artist.some((w) => theirs.has(w)) || !artist.length);
}
