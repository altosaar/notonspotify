/**
 * Is it time for the day's NTS run? Asked first by every run of
 * .github/workflows/daily.yml that a schedule started.
 *
 * GitHub starts scheduled runs late, by hours, and drops some, so the workflow
 * asks for the day's run several times over. This is what keeps a day from
 * having several, and it goes by Spotify's clock, not the calendar's. Spotify
 * counts its allowance, about 700 calls, over the 24 hours from the first one,
 * and a run spends 500: a second run inside those hours is cut off part-way and
 * locks the app out until they are up. So an asking goes ahead only if no run
 * has spent in the 23 hours before it. The hour less is for GitHub starting
 * today's run a little earlier than yesterday's. The askings are two hours
 * apart, so the one before yesterday's is always too soon, and after a day when
 * a later asking made the run, that later one keeps making it.
 *
 * Spent is what counts, not finished: a run that failed part-way has used its
 * calls all the same. One that broke before it got to them, while installing,
 * has used none, and the next asking tries again. Anything unclear counts as
 * spent, because spending twice is the worse mistake. A run asked for by hand
 * is never turned away, and counts like any other.
 *
 *   node scripts/due.mjs                         go=true|false → $GITHUB_OUTPUT
 *   node scripts/due.mjs 2026-12-27T23:50:00Z    the answer as if it were then
 */
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** How long after a run that spent, in milliseconds, before the next may start. */
export const APART = 23 * 3_600_000;
/** The job that does the work, and the step of it that spends Spotify calls. */
export const WORK = "daily";
export const SPENDS = "nts";

/**
 * @typedef {{ name: string, status?: string, conclusion?: string | null }} Step
 * @typedef {{ name: string, conclusion: string | null, steps?: Step[] }} Job
 * @typedef {{ id: number, started: string, jobs: Job[] }} Run
 */

/**
 * Whether a run got as far as spending Spotify calls, as far as can be told.
 * @param {Run} run
 */
export function spent(run) {
  return run.jobs.some((job) => {
    // Turned away by this script: the job that does the work was skipped.
    if (job.name !== WORK || job.conclusion === "skipped") return false;
    // An earlier step failed, and the one that spends was passed over. Only
    // that, said outright, lets a run off: no step by this name, or one still
    // waiting or under way, counts as spent.
    const step = job.steps?.find((s) => s.name === SPENDS);
    return !(step?.status === "completed" && step.conclusion === "skipped");
  });
}

/**
 * @param {number} now   milliseconds since the epoch
 * @param {Run[]} runs   the workflow's other runs, each with its jobs
 * @returns {{ go: boolean, why: string }}
 */
export function due(now, runs) {
  const at = (/** @type {Run} */ run) => Date.parse(run.started);
  const last = runs
    .filter((run) => at(run) > now - APART && at(run) <= now && spent(run))
    .sort((a, b) => at(b) - at(a))[0];
  const hours = APART / 3_600_000;
  return last
    ? { go: false, why: `run ${last.id} spent at ${last.started}, under ${hours} hours ago` }
    : { go: true, why: `no run has spent in the last ${hours} hours` };
}

function main() {
  const { GITHUB_EVENT_NAME, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_OUTPUT } = process.env;
  const now = process.argv[2] ? Date.parse(process.argv[2]) : Date.now();
  if (Number.isNaN(now)) throw new Error(`not a time: ${process.argv[2]}`);
  let verdict;
  if (GITHUB_EVENT_NAME !== "schedule") {
    verdict = { go: true, why: "asked for by hand" };
  } else {
    const api = (/** @type {string} */ path) =>
      JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 1 << 26 }));
    // Newest first, and thirty is many days of them: the last day's are all in there.
    const list = api(`repos/${GITHUB_REPOSITORY}/actions/workflows/daily.yml/runs?per_page=30`);
    /** @type {Run[]} */
    const runs = list.workflow_runs
      .map((/** @type {any} */ run) => ({
        id: run.id,
        started: run.run_started_at ?? run.created_at,
      }))
      // Not this run, and none after `now`: that is only ever so when asking about the past.
      .filter((/** @type {Run} */ run) => String(run.id) !== GITHUB_RUN_ID)
      .filter((/** @type {Run} */ run) => {
        const at = Date.parse(run.started);
        return at > now - APART && at <= now;
      })
      .map((/** @type {Run} */ run) => ({
        ...run,
        jobs: api(`repos/${GITHUB_REPOSITORY}/actions/runs/${run.id}/jobs`).jobs,
      }));
    verdict = due(now, runs);
  }
  console.log(`${verdict.go ? "going ahead" : "not needed"}: ${verdict.why}`);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `go=${verdict.go}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
