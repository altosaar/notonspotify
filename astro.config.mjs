import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import svelte from "@astrojs/svelte";

const ROOT = dirname(fileURLToPath(import.meta.url));
const FACES = resolve(ROOT, "faces.json");
const KEPT = resolve(ROOT, "kept.json");

/** Four flags and the id of an outpaint method. Only the shape of the id: which
 *  ones there are is the registry's business, and it forgives one it lacks. */
const valid = (choice) =>
  !!choice &&
  typeof choice === "object" &&
  Object.entries(choice).every(([key, value]) =>
    key === "outpaint"
      ? typeof value === "string" && /^[a-z0-9:+-]+$/.test(value)
      : ["include", "x10", "notext", "nonumbers"].includes(key) && typeof value === "boolean",
  );

/**
 * Lets the face picker at /faces save straight to faces.json.
 *
 * A browser cannot write to the repo, and a copy-the-JSON-and-paste-it step is a
 * step to forget. This is the standard way round it: one dev-server route that
 * takes the selection and writes the file. `apply: "serve"` means it exists in
 * `astro dev` and nowhere else — nothing is added to the built site.
 */
function facesWriter() {
  return {
    name: "faces-writer",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__faces", (req, res) => {
        // The player's save key changes one face and has to send the whole file
        // back, so it asks for the file first: read off the disk, not out of the
        // module graph, which does not hear about writes (see `watch` below).
        if (req.method === "GET") {
          res.setHeader("Content-Type", "application/json");
          return res.end(readFileSync(FACES, "utf8"));
        }
        if (req.method !== "POST") {
          res.statusCode = 405;
          return res.end();
        }
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", () => {
          try {
            // Parsed before writing, so a mangled request cannot leave the file
            // unreadable and take the next build down with it.
            const parsed = JSON.parse(body);
            const wrong = Object.entries(parsed).find(([, choice]) => !valid(choice));
            if (wrong) throw new Error(`not a choice: ${wrong[0]}`);
            writeFileSync(FACES, `${JSON.stringify(parsed, null, 2)}\n`);
            // The file is not watched, so the copy the pages import would stay
            // as it was until the server restarted. Dropped here instead, without
            // a reload: the next page load reads what was just saved.
            for (const mod of server.moduleGraph.getModulesByFile(FACES) ?? [])
              server.moduleGraph.invalidateModule(mod);
            res.statusCode = 204;
            res.end();
          } catch (error) {
            res.statusCode = 400;
            res.end(String(error));
          }
        });
      });
    },
  };
}

/** A kept procedural face: a spec, filed under the system and seed it says it is. */
const keptOk = ([key, spec]) =>
  !!spec &&
  typeof spec === "object" &&
  typeof spec.system === "string" &&
  typeof spec.seed === "string" &&
  [0, 1, 2, 3, 4].includes(spec.juice) &&
  key === `${spec.system}:${spec.seed}`;

/**
 * Lets the gallery at /procedural keep a face, in kept.json.
 *
 * The same arrangement as the picker's route above, for the same reason, and as
 * absent from the built site. What is written is the face's whole spec and not
 * its seed: the seed says where to look in a generator that may since have
 * changed, and the spec is the face.
 */
function keptWriter() {
  return {
    name: "kept-writer",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__kept", (req, res) => {
        if (req.method === "GET") {
          res.setHeader("Content-Type", "application/json");
          // Nothing kept yet is not an error, and not a file worth committing.
          return res.end(existsSync(KEPT) ? readFileSync(KEPT, "utf8") : "{}");
        }
        if (req.method !== "POST") {
          res.statusCode = 405;
          return res.end();
        }
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", () => {
          try {
            const parsed = JSON.parse(body);
            const wrong = Object.entries(parsed).find((entry) => !keptOk(entry));
            if (wrong) throw new Error(`not a kept face: ${wrong[0]}`);
            // Sorted, so that keeping a face is a diff of that face alone.
            const sorted = Object.fromEntries(
              Object.entries(parsed).sort(([a], [b]) =>
                a.localeCompare(b, "en", { numeric: true }),
              ),
            );
            writeFileSync(KEPT, `${JSON.stringify(sorted, null, 2)}\n`);
            res.statusCode = 204;
            res.end();
          } catch (error) {
            res.statusCode = 400;
            res.end(String(error));
          }
        });
      });
    },
  };
}

export default defineConfig({
  site: "https://notonspotify.jaan.io",
  output: "static",
  // Matches jaan.io: slash-less URLs, one .html file per route. There is only
  // one route here, so this is purely about the two sites behaving alike.
  trailingSlash: "never",
  build: { format: "file" },
  // Only for compiling the mirrored clocks.dev faces, which are .svelte files.
  // Nothing on the page is server-rendered by Svelte: the faces are mounted by
  // hand from clock.ts, one at a time, into the clock box.
  integrations: [svelte()],
  vite: {
    plugins: [facesWriter(), keptWriter()],
    server: {
      // faces.json is in the module graph, so every tick of a checkbox would
      // otherwise reload the page and reset all ten clocks mid-look. kept.json
      // is in nobody's graph, but it is written from a page full of running
      // clocks all the same.
      watch: { ignored: ["**/faces.json", "**/kept.json"] },
    },
  },
});
