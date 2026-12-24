import { afterEach, expect, test, vi } from "vitest";
import { onRequestPost } from "../functions/api/flag.ts";
import picks from "../nts.json";

const url = picks[0]!.sourceUrl;
const flag = (body: string, env = { GITHUB_TOKEN: "t" }) =>
  onRequestPost({ request: new Request("https://x/api/flag", { method: "POST", body }), env });
const github = (issues: { body: string }[]) => {
  const mock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === "POST" ? new Response("{}", { status: 201 }) : Response.json(issues),
  );
  vi.stubGlobal("fetch", mock);
  return mock;
};
afterEach(() => vi.unstubAllGlobals());

test("a listed track opens one labelled issue naming it", async () => {
  const mock = github([]);
  expect((await flag(JSON.stringify({ url }))).status).toBe(201);
  const sent = JSON.parse(String(mock.mock.calls[1]![1]!.body));
  expect(sent.labels).toEqual(["flagged"]);
  expect(sent.body).toContain(`<${url}>`);
});

test("a track flagged before opens nothing", async () => {
  const mock = github([{ body: `- Plays: <${url}>` }]);
  expect((await flag(JSON.stringify({ url }))).status).toBe(200);
  expect(mock).toHaveBeenCalledTimes(1);
});

test("anything not on the list never reaches GitHub", async () => {
  const mock = github([]);
  for (const body of ["", "null", "{}", '{"url":"https://evil.example"}'])
    expect((await flag(body)).status).toBe(404);
  expect(mock).not.toHaveBeenCalled();
});
