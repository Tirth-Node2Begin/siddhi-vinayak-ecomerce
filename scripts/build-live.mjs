// Builds the two folders that go to the server (docs/backend.md §16). Everything in them is generated:
// change the source and run this again. Never edit a file in them by hand, except .env.
//
//   crm-live/        the CRM: the web root of crm-siddhi-vinayak.node2begin.com
//     crm/ _next/      the built pages (frontend/)
//     api/ backend/    the staff API; backend/ is closed to the web
//   website-live/    the website: the web root of siddhi-vinayak.node2begin.com
//     *.html _next/    the built pages (storefront/)
//     api/ page.php backend/    the website API and the product pages; backend/ is closed to the web
//
// The two share nothing but the database. Each has its own .htaccess, and an .env that is made once and never changed
// again. .env.example is the same list without values, and goes into git.
//
//   node scripts/build-live.mjs          build, check, then replace both folders
//   node scripts/build-live.mjs --dry    stop before replacing them, and leave the result in crm-live.new/ and website-live.new/
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const CRM = "crm-live";
const WEBSITE = "website-live";
// belongs to the server: a rebuild never moves or deletes it, and git ignores it
const KEEP = {
  [CRM]: [".env", "media", "backend/storage"],
  // data/ held accounts before they moved into the database. A server that still has one keeps it, closed by .htaccess.
  [WEBSITE]: [".env", "media", "data", "backend/storage"],
};
const MUST_EXIST = {
  [CRM]: [
    ...[".htaccess", "404.html", "crm/index.html", "_next/static", "api/index.php", "api/.htaccess", "media/.htaccess"],
    ...[".htaccess", "config.php", "src/api.php", "vendor/autoload.php", "database/migrate.php", "version.txt", "storage"].map((f) => `backend/${f}`),
  ],
  [WEBSITE]: [
    ...[".htaccess", "index.html", "products.html", "product.html", "404.html", "_next/static", "images", "page.php", "api/index.php", "api/.htaccess"],
    ...[".htaccess", "config.website.php", "src/website.php", "vendor/autoload.php", "version.txt", "storage"].map((f) => `backend/${f}`),
  ],
};

const root = path.resolve(import.meta.dirname, "..");
const from = (...parts) => path.join(root, ...parts);
const next = (folder, ...parts) => path.join(root, `${folder}.new`, ...parts);
const template = (name) => from("scripts/live", name);
const copy = (source, target) => cpSync(source, target, { recursive: true });
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1e8 });

// storefront/ brings its own Node.js. The one on this PC can be too old for both builds. The server needs none.
const env = { ...process.env };
const PATH = Object.keys(env).find((key) => key.toUpperCase() === "PATH");
env[PATH] = [from("storefront/node_modules/node/bin"), env[PATH]].join(path.delimiter);

console.log("> Building the CRM and the website");
const build = (folder) =>
  new Promise((done, failed) => {
    const run = spawn("npm run build", { cwd: from(folder), stdio: "inherit", env, shell: true });
    run.on("close", (code) => (code === 0 ? done() : failed(new Error(`The build of ${folder}/ failed. Nothing was changed.`))));
  });
await Promise.all([build("frontend"), build("storefront")]);

console.log("> Putting both folders together");
for (const folder of [CRM, WEBSITE]) rmSync(next(folder), { recursive: true, force: true });
copy(from("frontend/out"), next(CRM));
// The start page of the exported site is a placeholder. .htaccess opens the CRM there.
for (const name of readdirSync(next(CRM))) if (/^(index\.|__next\.)/.test(name)) rmSync(next(CRM, name));
copy(from("storefront/out"), next(WEBSITE));

// Only files that git doesn't ignore, so settings, uploads and logs stay on this PC
for (const file of git("ls-files", "-co", "--exclude-standard", "-z", "--", "backend").split("\0")) {
  if (!file || !existsSync(from(file))) continue;
  const [, top, rest = ""] = file.match(/^backend\/([^/]+)\/?(.*)$/);
  if (top === "public") {
    // product pages for shoppers: the website has its own
    if (rest !== "page.php") copy(from(file), next(CRM, rest));
  } else if (top === "public-website") {
    // its .htaccess is for a PC only
    if (rest !== ".htaccess") copy(from(file), next(WEBSITE, rest));
  } else if (!["tests", "phpunit.xml", "config.example.php"].includes(top)) {
    copy(from(file), next(CRM, file));
  }
}
// /api/v1/health shows it: the commit that this was built from
const changed = git("status", "--porcelain", "--", "frontend", "backend", "storefront") === "" ? "" : "-changed";
writeFileSync(next(CRM, "backend/version.txt"), git("log", "-1", "--format=%h", "--", "frontend", "backend", "storefront").trim() + changed);
execFileSync(
  process.execPath,
  [from("scripts/local.mjs"), "composer", "install", "--no-dev", "--optimize-autoloader", "--no-interaction", `--working-dir=${next(CRM, "backend")}`],
  { stdio: "inherit" },
);
// The database is changed from one place only: the CRM's folder
cpSync(next(CRM, "backend"), next(WEBSITE, "backend"), { recursive: true, filter: (file) => file !== next(CRM, "backend", "database") });
copy(template("config.php"), next(CRM, "backend/config.php"));
copy(template("config.php"), next(WEBSITE, "backend/config.website.php"));

copy(template("website.htaccess"), next(WEBSITE, ".htaccess"));
copy(template("crm.env"), next(CRM, ".env.example"));
copy(template("website.env"), next(WEBSITE, ".env.example"));

console.log("> Checking both folders");
const problems = [];
// A password from this PC or from a finished .env must never end up in another file that is uploaded
const read = (file) => (existsSync(from(file)) ? readFileSync(from(file), "utf8") : "");
const secrets = [
  ...Object.values(JSON.parse(read(".local/db-passwords.json") || "{}")),
  ...[...`${read("backend/config.php")}\n${read("backend/config.website.php")}`.matchAll(/'\w*(?:PASSWORD|SECRET|KEY)\w*'\s*=>\s*(["'])(.+?)\1/g)].map((match) => match[2]),
  ...["storefront/.env", "storefront/.env.local", "storefront/.env.production", `${CRM}/.env`, `${WEBSITE}/.env`]
    .flatMap((file) => [...read(file).matchAll(/^\w*(?:PASSWORD|SECRET|KEY)\w*=[ \t]*["']?(.+?)["']?\s*$/gm)])
    .map((match) => match[1]),
].filter((value) => value.length >= 8);
const sizes = {};
for (const folder of [CRM, WEBSITE]) {
  problems.push(...MUST_EXIST[folder].filter((file) => !existsSync(next(folder, file))).map((file) => `${folder}/${file} is missing.`));
  for (const file of [".env", "media/x.webp", "backend/storage/logs/x", ...(folder === WEBSITE ? ["data/x"] : [])]) {
    try {
      git("check-ignore", "-q", `${folder}/${file}`);
    } catch {
      problems.push(`git does not ignore ${folder}/${file}. Add it to .gitignore.`);
    }
  }
  const files = readdirSync(next(folder), { recursive: true }).filter((file) => statSync(next(folder, file)).isFile());
  for (const file of files) {
    const content = readFileSync(next(folder, file));
    if (secrets.some((secret) => content.includes(secret))) problems.push(`${folder}/${file} contains a password or key.`);
  }
  sizes[folder] = `${files.length} files, ${(files.reduce((sum, file) => sum + statSync(next(folder, file)).size, 0) / 1048576).toFixed(1)} MB`;
}
if (problems.length > 0) {
  console.error(`\nStopped. ${CRM}/ and ${WEBSITE}/ were not changed:\n  - ${problems.join("\n  - ")}`);
  process.exit(1);
}
if (process.argv.includes("--dry")) {
  console.log(`\n${CRM}.new/ and ${WEBSITE}.new/ are ready to compare. ${CRM}/ and ${WEBSITE}/ were not changed.`);
  process.exit();
}

/** The first .env: the template with secrets of its own. An .env that exists stays as it is. */
function settings(folder, name) {
  const file = from(folder, ".env");
  const sample = readFileSync(template(name), "utf8").replaceAll("\r\n", "\n");
  if (!existsSync(file)) writeFileSync(file, sample.replace(/^(\w+_SECRET)=$/gm, (_, key) => `${key}=${randomBytes(32).toString("base64url")}`));
  const mine = readFileSync(file, "utf8");
  return [...sample.matchAll(/^(\w+)=/gm)].map((match) => match[1]).filter((key) => !new RegExp(`^\\s*${key}\\s*=[ \\t]*[^\\s#]`, "m").test(mine));
}

console.log("> Replacing both folders");
for (const [folder, name] of [[CRM, "crm.env"], [WEBSITE, "website.env"]]) {
  mkdirSync(from(folder), { recursive: true });
  const clear = (inside) => {
    for (const entry of readdirSync(from(folder, inside))) {
      const file = path.posix.join(inside, entry);
      if (KEEP[folder].includes(file)) continue;
      if (KEEP[folder].some((kept) => kept.startsWith(`${file}/`))) clear(file);
      else rmSync(from(folder, file), { recursive: true, force: true, maxRetries: 5 });
    }
  };
  clear("");
  copy(next(folder), from(folder));
  rmSync(next(folder), { recursive: true, force: true, maxRetries: 5 });
  const empty = settings(folder, name);
  console.log(`\n${folder}/ is ready: ${sizes[folder]}.${empty.length > 0 ? ` Still empty in its .env: ${empty.join(", ")}.` : ""}`);
}
