// Runs after `next build`. Next.js 16 on Windows writes the files that links load early as folders
// (about/__next.X/about/__PAGE__.txt), but the browser asks for about/__next.X.about.__PAGE__.txt.
// On other systems there is nothing to do.
import { readdirSync, renameSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

function flatten(folder, prefix, target) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const name = `${prefix}.${entry.name}`;
    if (entry.isDirectory()) flatten(join(folder, entry.name), name, target);
    else renameSync(join(folder, entry.name), join(target, name));
  }
  rmdirSync(folder);
}
function walk(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "_next") continue;
    if (entry.name.startsWith("__next.")) flatten(join(folder, entry.name), entry.name, folder);
    else walk(join(folder, entry.name));
  }
}
walk(fileURLToPath(new URL("../out", import.meta.url)));
