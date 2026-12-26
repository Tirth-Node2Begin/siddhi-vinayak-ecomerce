// Builds live/, the complete website that goes to the server (docs/backend.md §16). Everything in it is generated:
// change the source and run this again. Never edit a file in live/ by hand.
//
//   live/public_html/        the built site and backend/public
//   live/public_html-app/    the rest of backend/, with the PHP packages for the server
//
//   node scripts/build-live.mjs          build, check, then replace live/
//   node scripts/build-live.mjs --dry    stop before replacing live/, and leave the result in live.new/
import { execFileSync, execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const SITE = "public_html";
const APP = "public_html-app";
// belongs to the server: a rebuild never moves or deletes it, and git ignores it
const KEEP = [`${SITE}/media`, `${APP}/config.php`, `${APP}/storage`];
// in backend/, but not for public_html-app
const SKIP = /^backend\/(public\/|tests\/|phpunit\.xml$)/;
const MUST_EXIST = [
  ...["index.html", "404.html", "crm/index.html", ".htaccess", "page.php", "api/index.php", "api/.htaccess", "media/.htaccess"].map((f) => `${SITE}/${f}`),
  ...[".htaccess", "src/api.php", "vendor/autoload.php", "database/migrate.php", "version.txt"].map((f) => `${APP}/${f}`),
];

const root = path.resolve(import.meta.dirname, "..");
const live = path.join(root, "live");
const next = path.join(root, "live.new");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1e8 });

console.log("> Building the frontend");
execSync("npm run build", { cwd: path.join(root, "frontend"), stdio: "inherit" });

console.log("> Putting live.new/ together");
rmSync(next, { recursive: true, force: true });
cpSync(path.join(root, "frontend/out"), path.join(next, SITE), { recursive: true });
// Only files that git doesn't ignore, so config.php, uploads and logs stay on this PC
for (const file of git("ls-files", "-co", "--exclude-standard", "-z", "--", "backend").split("\0")) {
  if (!file || !existsSync(path.join(root, file))) continue;
  if (file.startsWith("backend/public/")) cpSync(path.join(root, file), path.join(next, SITE, path.relative("backend/public", file)));
  else if (!SKIP.test(file)) cpSync(path.join(root, file), path.join(next, APP, path.relative("backend", file)));
}
// /api/v1/health shows it: the commit that the website was built from
const changed = git("status", "--porcelain", "--", "frontend", "backend") === "" ? "" : "-changed";
writeFileSync(path.join(next, APP, "version.txt"), git("log", "-1", "--format=%h", "--", "frontend", "backend").trim() + changed);
execFileSync(
  process.execPath,
  [path.join(root, "scripts/local.mjs"), "composer", "install", "--no-dev", "--optimize-autoloader", "--no-interaction", `--working-dir=${path.join(next, APP)}`],
  { stdio: "inherit" },
);

console.log("> Checking live.new/");
const problems = MUST_EXIST.filter((file) => !existsSync(path.join(next, file))).map((file) => `${file} is missing.`);
for (const file of [...KEEP.slice(1, 2), `${APP}/storage/logs/x`, `${SITE}/media/x.webp`]) {
  try {
    git("check-ignore", "-q", `live/${file}`);
  } catch {
    problems.push(`git does not ignore live/${file}. Add it to .gitignore.`);
  }
}
// A password from this PC must never end up in a file that is uploaded
const read = (file) => (existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), "utf8") : "");
const secrets = [
  ...Object.values(JSON.parse(read(".local/db-passwords.json") || "{}")),
  ...[...read("backend/config.php").matchAll(/'\w*(?:PASSWORD|SECRET|KEY)\w*'\s*=>\s*(["'])(.+?)\1/g)].map((match) => match[2]),
].filter((value) => value.length >= 8);
const files = readdirSync(next, { recursive: true }).filter((file) => statSync(path.join(next, file)).isFile());
for (const file of files) {
  const content = readFileSync(path.join(next, file));
  if (secrets.some((secret) => content.includes(secret))) problems.push(`${file} contains a password or key of this PC.`);
}
if (problems.length > 0) {
  console.error(`\nStopped. live/ was not changed:\n  - ${problems.join("\n  - ")}`);
  process.exit(1);
}
const megabytes = files.reduce((sum, file) => sum + statSync(path.join(next, file)).size, 0) / 1048576;
if (process.argv.includes("--dry")) {
  console.log("\nlive.new/ is ready to compare with live/, which was not changed.");
  process.exit();
}

console.log("> Replacing live/");
mkdirSync(live, { recursive: true });
const clear = (folder) => {
  for (const name of readdirSync(path.join(live, folder))) {
    const file = path.posix.join(folder, name);
    if (KEEP.includes(file)) continue;
    if (KEEP.some((kept) => kept.startsWith(`${file}/`))) clear(file);
    else rmSync(path.join(live, file), { recursive: true, force: true, maxRetries: 5 });
  }
};
clear("");
cpSync(next, live, { recursive: true });
rmSync(next, { recursive: true, force: true, maxRetries: 5 });
console.log(`\nlive/ is ready: ${files.length} files, ${megabytes.toFixed(1)} MB.`);
