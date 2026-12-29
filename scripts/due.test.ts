/**
 * The day's NTS run is asked for three times and wanted once. A wrong answer
 * here is either a day with no new picks, or a second run inside Spotify's 24
 * hours, which is cut off part-way and locks the app out. Neither shows up as a
 * failure anywhere.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { APART, SPENDS, WORK, due, spent } from "./due.mjs";

const at = (time: string) => Date.parse(time);
const iso = (ms: number) => new Date(ms).toISOString();
const HOUR = 3_600_000;

type Step = { name: string; status: string; conclusion: string | null };
/** The steps of the job that does the work, as GitHub lists them, up to the one that spends. */
const steps = (nts: [string, string | null], before = "success"): Step[] => [
  { name: "Set up job", status: "completed", conclusion: "success" },
  { name: "Run npm ci", status: "completed", conclusion: before },
  { name: "nts", status: nts[0], conclusion: nts[1] },
];
/** A run of the workflow, by what became of the job that does the work. */
const run = (
  id: number,
  started: string,
  conclusion: string | null = "success",
  jobSteps?: Step[],
) => ({
  id,
  started,
  jobs: [
    { name: "due", conclusion: "success" },
    { name: "daily", conclusion, ...(jobSteps ? { steps: jobSteps } : {}) },
  ],
});

describe("whether a run spent Spotify calls", () => {
  it("did, if it got to the step that spends, however that step ended", () => {
    for (const ending of ["success", "failure", "cancelled"])
      expect(spent(run(1, "2026-12-28T23:44:00Z", ending, steps(["completed", ending])))).toBe(
        true,
      );
    expect(spent(run(1, "2026-12-28T23:44:00Z", null, steps(["in_progress", null])))).toBe(true);
  });

  it("did not, if an earlier step failed and that one was passed over", () => {
    const broke = run(
      1,
      "2026-12-28T23:44:00Z",
      "failure",
      steps(["completed", "skipped"], "failure"),
    );
    expect(spent(broke)).toBe(false);
  });

  it("did not, if the job that does the work was skipped", () => {
    expect(spent(run(1, "2026-12-28T23:44:00Z", "skipped"))).toBe(false);
    expect(spent(run(1, "2026-12-28T23:44:00Z", "skipped", []))).toBe(false);
    expect(spent({ id: 1, started: "", jobs: [{ name: "due", conclusion: "failure" }] })).toBe(
      false,
    );
  });

  it("is taken to have, whenever GitHub does not say", () => {
    // No steps listed, as for a run from before the step had this name; the
    // step not listed; the step still waiting though the job is over.
    expect(spent(run(1, "2026-12-28T23:44:00Z", "failure"))).toBe(true);
    expect(spent(run(1, "2026-12-28T23:44:00Z", "failure", []))).toBe(true);
    expect(spent(run(1, "2026-12-28T23:44:00Z", "cancelled", steps(["queued", null])))).toBe(true);
    const old = [{ name: "Run npm run nts", status: "completed", conclusion: "success" }];
    expect(spent(run(1, "2026-12-28T23:44:00Z", "success", old))).toBe(true);
  });
});

describe("whether it is time for the day's run", () => {
  it("is, when nothing has run", () => {
    expect(due(at("2026-12-28T20:10:00Z"), []).go).toBe(true);
  });

  it("is, a day after the last one", () => {
    const verdict = due(at("2026-12-28T23:44:11Z"), [run(1, "2026-12-27T23:44:11Z")]);
    expect(verdict).toEqual({ go: true, why: "no run has spent in the last 23 hours" });
  });

  it("is not, inside the 23 hours after a run that spent, and says which", () => {
    const verdict = due(at("2026-12-29T01:44:00Z"), [run(7, "2026-12-28T23:44:11Z")]);
    expect(verdict.go).toBe(false);
    expect(verdict.why).toBe("run 7 spent at 2026-12-28T23:44:11Z, under 23 hours ago");
  });

  it("turns on the 23 hours exactly", () => {
    const last = [run(1, "2026-12-27T23:44:00Z")];
    expect(due(at("2026-12-28T22:43:59Z"), last).go).toBe(false);
    expect(due(at("2026-12-28T22:44:00Z"), last).go).toBe(true);
    expect(APART).toBe(23 * HOUR);
  });

  it("allows today's run to start up to an hour earlier than yesterday's did", () => {
    const yesterday = [run(1, "2026-12-27T23:44:00Z")];
    expect(due(at("2026-12-28T23:10:00Z"), yesterday).go).toBe(true);
    expect(due(at("2026-12-28T22:50:00Z"), yesterday).go).toBe(true);
    expect(due(at("2026-12-28T22:40:00Z"), yesterday).go).toBe(false);
  });

  it("is not while a run is still at work", () => {
    expect(due(at("2026-12-28T23:50:00Z"), [run(7, "2026-12-28T23:44:11Z", null)]).go).toBe(false);
  });

  it("is not after a run that failed or was stopped part-way: it spent its calls", () => {
    for (const ending of ["failure", "cancelled", "timed_out"])
      expect(due(at("2026-12-29T01:44:00Z"), [run(7, "2026-12-28T23:44:11Z", ending)]).go).toBe(
        false,
      );
  });

  it("still is after a run that broke while setting up, and spent nothing", () => {
    const broke = run(
      7,
      "2026-12-28T23:44:11Z",
      "failure",
      steps(["completed", "skipped"], "failure"),
    );
    expect(due(at("2026-12-29T01:44:00Z"), [broke]).go).toBe(true);
  });

  it("still is after runs that were themselves turned away, or broke before the work", () => {
    const others = [
      run(8, "2026-12-28T21:00:00Z", "skipped"),
      { id: 9, started: "2026-12-28T22:15:00Z", jobs: [{ name: "due", conclusion: "failure" }] },
    ];
    expect(due(at("2026-12-28T23:44:00Z"), others).go).toBe(true);
  });

  it("goes by the latest run that spent, in whatever order they are given", () => {
    const runs = [
      run(1, "2026-12-27T23:44:00Z"),
      run(3, "2026-12-28T23:50:00Z", "skipped"),
      run(2, "2026-12-28T12:00:00Z"),
    ];
    expect(due(at("2026-12-29T01:44:00Z"), runs).why).toContain("run 2 ");
    expect(due(at("2026-12-29T11:00:00Z"), runs).go).toBe(true);
  });

  it("counts a run made by hand at any hour: that evening's askings are all too soon", () => {
    const byHand = [run(5, "2026-12-28T15:00:00Z")];
    for (const asking of ["2026-12-28T23:40:00Z", "2026-12-29T01:40:00Z", "2026-12-29T03:40:00Z"])
      expect(due(at(asking), byHand).go).toBe(false);
    expect(due(at("2026-12-29T23:40:00Z"), byHand).go).toBe(true);
  });

  /** A stretch of days of three askings, as GitHub might start them: which made the run. */
  const stretch = (days: number, arrival: (day: number, asking: number) => number | null) => {
    const history: ReturnType<typeof run>[] = [];
    const made: string[] = [];
    let id = 0;
    for (let day = 0; day < days; day++)
      for (const [n, asked] of [20, 22, 24].entries()) {
        const late = arrival(day, n);
        if (late === null) continue;
        const started = iso(Date.UTC(2026, 11, 21 + day, asked, 10) + late * HOUR);
        const go = due(at(started), history).go;
        history.push(run(++id, started, go ? "success" : "skipped"));
        if (go) made.push(started.slice(5, 16));
      }
    return made;
  };

  it("gives one run a day when every asking starts three and a half hours late", () => {
    expect(stretch(4, () => 3.5)).toEqual([
      "12-21T23:40",
      "12-22T23:40",
      "12-23T23:40",
      "12-24T23:40",
    ]);
  });

  it("has a later asking make the run when the first never comes, and keeps to it after", () => {
    // The fourth day's first asking is dropped. The second makes the run, two
    // hours later than usual, and from then on the first is always too soon:
    // never two runs inside 24 hours, at the price of the later hour.
    const made = stretch(7, (day, n) => (day === 3 && n === 0 ? null : 3.5));
    expect(made).toEqual([
      "12-21T23:40",
      "12-22T23:40",
      "12-23T23:40",
      "12-25T01:40",
      "12-26T01:40",
      "12-27T01:40",
      "12-28T01:40",
    ]);
  });

  it("never starts two runs less than 23 hours apart, however unevenly GitHub starts them", () => {
    // Lateness anywhere from none to five hours, different for every asking.
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const history: ReturnType<typeof run>[] = [];
    const made: number[] = [];
    let id = 0;
    for (let day = 0; day < 400; day++) {
      const arrivals = [20, 22, 24]
        .map((asked) => Date.UTC(2026, 0, 1 + day, asked, 10) + random() * 5 * HOUR)
        .filter(() => random() > 0.15)
        .sort((a, b) => a - b);
      for (const now of arrivals) {
        const go = due(now, history.slice(-12)).go;
        history.push(run(++id, iso(now), go ? "success" : "skipped"));
        if (go) made.push(now);
      }
    }
    const gaps = made.slice(1).map((t, i) => (t - made[i]!) / HOUR);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(23);
    // And it is still nearly one a day: most days get their run.
    expect(made.length).toBeGreaterThan(340);
  });
});

describe("the workflow it stands in front of", () => {
  const file = join(import.meta.dirname, "../.github/workflows/daily.yml");
  const workflow = parse(readFileSync(file, "utf8"));

  it("has the work in a job of the name this looks for, behind this", () => {
    // Rename the job and every asking would find nothing spent, and spend again.
    expect(workflow.jobs[WORK].needs).toBe("due");
    expect(workflow.jobs[WORK].if).toBe("needs.due.outputs.go == 'true'");
    expect(workflow.jobs.due.outputs.go).toBe("${{ steps.due.outputs.go }}");
    expect(workflow.jobs.due.steps.at(-1)).toMatchObject({
      id: "due",
      run: "node scripts/due.mjs",
    });
  });

  it("has one step of the name this looks for, and it is the one that spends", () => {
    const named = workflow.jobs[WORK].steps.filter(
      (step: { name?: string }) => step.name === SPENDS,
    );
    expect(named).toHaveLength(1);
    expect(named[0].run).toBe("npm run nts");
  });

  it("asks more than once, two hours apart or more", () => {
    // Nearer than twice the hour of leeway, and the asking before yesterday's
    // could pass for today's: a run inside Spotify's 24 hours.
    const hours: number[] = workflow.on.schedule.map(({ cron }: { cron: string }) => {
      const [minute, hour, ...rest] = cron.split(" ");
      expect(rest).toEqual(["*", "*", "*"]);
      return Number(hour) + Number(minute) / 60;
    });
    expect(hours.length).toBeGreaterThan(1);
    const leeway = 24 - APART / HOUR;
    for (const [i, hour] of hours.entries()) {
      const next = hours[(i + 1) % hours.length]!;
      expect((next - hour + 24) % 24).toBeGreaterThanOrEqual(2 * leeway);
    }
  });
});
