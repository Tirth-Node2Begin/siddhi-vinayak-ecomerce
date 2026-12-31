// Runs after "npm run build". On Windows, Next 16.5.3 writes the prefetch files of a page into folders
// (__next.crm/orders/__PAGE__.txt), but the browser asks for one file name with dots (__next.crm.orders.__PAGE__.txt).
// Delete this file when Next does it right: the build then finds nothing to move.
import { readdirSync, renameSync, rmSync } from "node:fs";
import { join, relative, sep } from "node:path";

const out = process.argv[2] ?? join(import.meta.dirname, "out");
let moved = 0;
for (const folder of readdirSync(out, { recursive: true, withFileTypes: true })) {
  if (!folder.isDirectory() || !folder.name.startsWith("__next.")) continue;
  const path = join(folder.parentPath, folder.name);
  for (const file of readdirSync(path, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue;
    const from = join(file.parentPath, file.name);
    renameSync(from, join(folder.parentPath, relative(folder.parentPath, from).split(sep).join(".")));
    moved++;
  }
  rmSync(path, { recursive: true });
}
if (moved > 0) console.log(`Prefetch files put in their place: ${moved}`);

// The sample photos are only for the store pages of `next dev` (docs/frontend.md §3)
rmSync(join(out, "images/sample"), { recursive: true, force: true });
