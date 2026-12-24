/** Take the pick named in a flag issue's text (env BODY) out of nts.json. */
import { readFileSync, writeFileSync } from "node:fs";

const picks = JSON.parse(readFileSync("nts.json", "utf8"));
const kept = picks.filter((pick) => !process.env.BODY.includes(`<${pick.sourceUrl}>`));
if (picks.length - kept.length !== 1)
  throw new Error(`expected one pick in the issue, found ${picks.length - kept.length}`);
writeFileSync("nts.json", `${JSON.stringify(kept, null, 2)}\n`);
