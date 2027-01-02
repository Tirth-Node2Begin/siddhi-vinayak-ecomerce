// The PHP side for development: an Apache and a MariaDB of our own in .local/, run from XAMPP's programs.
// XAMPP's settings, its databases and its own Apache and MySQL are never touched.
//
//   node scripts/local.mjs start             start both; the first run creates the databases and backend/config.php
//   node scripts/local.mjs stop
//   node scripts/local.mjs grants            give the website's database user its rights; after every migration
//   node scripts/local.mjs php <file> …      run PHP with our php.ini and the owner password for migrate and seed
//   node scripts/local.mjs composer <…>      Composer in backend/ (downloaded on first use)
//   node scripts/local.mjs site              put the built CRM and the built website together with their PHP, as on the server
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import path from "node:path";

const slash = (p) => p.replaceAll("\\", "/");
const ROOT = slash(path.resolve(import.meta.dirname, ".."));
const LOCAL = `${ROOT}/.local`;
const PORTS = { dev: 8083, website: 8084, site: 8081, shop: 8085, test: 8082, db: 3307 };

function fail(message) {
  console.error(message);
  process.exit(1);
}

const xampp = [process.env.XAMPP_DIR, ..."CDEFG".split("").map((drive) => `${drive}:/xampp`)]
  .filter(Boolean)
  .map(slash)
  .find((dir) => existsSync(`${dir}/php/php.exe`) && existsSync(`${dir}/apache/bin/httpd.exe`));
if (!xampp) fail("XAMPP was not found. Install it from https://www.apachefriends.org or set XAMPP_DIR to its folder.");

// PHPRC: every PHP we start reads .local/php.ini, also the ones that Composer starts
const env = { ...process.env, PHPRC: LOCAL, PATH: `${xampp}/php;${xampp}/apache/bin;${process.env.PATH}` };
const run = (exe, args, options = {}) =>
  spawnSync(exe, args, { encoding: "utf8", windowsHide: true, env, ...options });

const isUp = (port) =>
  new Promise((resolve) => {
    const socket = connect(port, "127.0.0.1", () => resolve(true) || socket.destroy());
    socket.on("error", () => resolve(false));
  });

function isRunning(pid) {
  try {
    return process.kill(pid, 0); // 0 only asks
  } catch {
    return false;
  }
}

async function waitFor(done, problem) {
  for (let i = 0; i < 60; i++) {
    if (await done()) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  fail(`${problem} See .local/logs/.`);
}

function detached(exe, args) {
  spawn(exe, args, { detached: true, stdio: "ignore", windowsHide: true, env }).unref();
}

// ---- settings files, written on every start so they follow this script ----

function writeSettings() {
  for (const dir of ["logs", "tmp", "site/public_html", "site/website"]) mkdirSync(`${LOCAL}/${dir}`, { recursive: true });
  // limits as on the server (backend.md §4.12)
  writeFileSync(
    `${LOCAL}/php.ini`,
    `extension_dir="${xampp}/php/ext"
${["mbstring", "curl", "exif", "fileinfo", "gd", "intl", "mysqli", "openssl", "pdo_mysql", "zip"].map((e) => `extension=${e}`).join("\n")}
date.timezone=UTC
display_errors=Off
zend.exception_ignore_args=On
log_errors=On
error_log="${LOCAL}/logs/php.log"
memory_limit=256M
upload_max_filesize=12M
post_max_size=13M
upload_tmp_dir="${LOCAL}/tmp"
sys_temp_dir="${LOCAL}/tmp"
session.save_path="${LOCAL}/tmp"
curl.cainfo="${xampp}/apache/bin/curl-ca-bundle.crt"
openssl.cafile="${xampp}/apache/bin/curl-ca-bundle.crt"
; without a port in the settings, mysqli opens this project's database, not XAMPP's
mysqli.default_port=${PORTS.db}
`,
  );
  // Use a separate cookie login without changing XAMPP's global phpMyAdmin settings.
  const admin = `${LOCAL}/phpMyAdmin`;
  if (!existsSync(`${admin}/config.inc.php`)) {
    cpSync(`${xampp}/phpMyAdmin`, admin, {
      recursive: true,
      filter: (file) => !["config.inc.php", "setup", "tmp"].includes(path.basename(file)),
    });
    writeFileSync(
      `${admin}/config.inc.php`,
      `<?php
$cfg['blowfish_secret'] = '${randomBytes(24).toString("base64url")}';
$cfg['Servers'][1]['auth_type'] = 'cookie';
$cfg['Servers'][1]['host'] = '127.0.0.1';
$cfg['Servers'][1]['port'] = '${PORTS.db}';
$cfg['Servers'][1]['AllowNoPassword'] = false;
$cfg['TempDir'] = '${LOCAL}/tmp';
`,
    );
  }
  const modules = "alias authz_core authz_host deflate dir env expires filter headers log_config mime rewrite setenvif";
  const dlls = ["php8ts", "libpq", "brotlidec"].filter((d) => existsSync(`${xampp}/php/${d}.dll`));
  const site = (port, root, extra = "") => `
Listen 127.0.0.1:${port}
<VirtualHost 127.0.0.1:${port}>
  DocumentRoot "${root}"
  <Directory "${root}">
    AllowOverride All
    Options FollowSymLinks
    Require all granted
  </Directory>${extra}
</VirtualHost>`;
  writeFileSync(
    `${LOCAL}/httpd.conf`,
    `ServerRoot "${xampp}/apache"
ServerName localhost
PidFile "${LOCAL}/httpd.pid"
ErrorLog "${LOCAL}/logs/apache-error.log"
AcceptFilter http none
AcceptFilter https none
${modules.split(" ").map((m) => `LoadModule ${m}_module modules/mod_${m}.so`).join("\n")}
${dlls.map((d) => `LoadFile "${xampp}/php/${d}.dll"`).join("\n")}
LoadModule php_module "${xampp}/php/php8apache2_4.dll"
PHPIniDir "${LOCAL}"
TypesConfig conf/mime.types
LogFormat "%h %t \\"%m %U %H\\" %>s %b" common
CustomLog "${LOCAL}/logs/access.log" common
DirectoryIndex index.html index.php
<FilesMatch "\\.php$">
  SetHandler application/x-httpd-php
</FilesMatch>
<Directory />
  AllowOverride None
  Require all denied
</Directory>
# for next dev, plus phpMyAdmin on this PC only
${site(
  PORTS.dev,
  `${ROOT}/backend/public`,
  `
  Alias /phpmyadmin "${admin}"
  <Directory "${admin}">
    Require all granted
  </Directory>`,
)}
# the website API, for the storefront
${site(
  PORTS.website,
  `${ROOT}/backend/public-website`,
  `
  Alias /media "${ROOT}/backend/public/media"
  <Directory "${ROOT}/backend/public/media">
    AllowOverride All
    Require all granted
  </Directory>`,
)}
# the built site as it is on the server
${site(PORTS.site, `${LOCAL}/site/public_html`)}
# the built website as it is on the server
${site(PORTS.shop, `${LOCAL}/site/website`)}
# the API on the test database, for PHPUnit
${site(PORTS.test, `${ROOT}/backend/public`, "\n  SetEnv SV_DB_NAME sv_test")}
`,
  );
}

// ---- database ----

const data = `${LOCAL}/mariadb`;
const passwordFile = `${LOCAL}/db-passwords.json`;
const credentials = () => (existsSync(passwordFile) ? JSON.parse(readFileSync(passwordFile, "utf8")) : {});
const rootEnv = (password = credentials().root) => ({ ...env, MYSQL_PWD: password ?? "" });

const sql = (query, password) => {
  const args = ["--no-defaults", "-h127.0.0.1", `-P${PORTS.db}`, "-uroot", "--batch", "--raw", "--skip-column-names"];
  const result = run(`${xampp}/mysql/bin/mysql.exe`, args, { input: query, env: rootEnv(password) });
  if (result.status !== 0) fail("Local database command failed. Check the project database settings.");
  return result.stdout.trim();
};

async function startDatabase() {
  if (!existsSync(`${data}/mysql`)) {
    console.log("Creating the local database (first time only)...");
    const result = run(`${xampp}/mysql/bin/mysql_install_db.exe`, [`--datadir=${data}`, `--port=${PORTS.db}`]);
    if (result.status !== 0) fail(`The database could not be created:\n${result.stdout}${result.stderr}`);
  }
  if (!(await isUp(PORTS.db))) {
    detached(`${xampp}/mysql/bin/mysqld.exe`, [
      "--no-defaults",
      `--datadir=${data}`,
      `--port=${PORTS.db}`,
      "--bind-address=127.0.0.1",
      `--log-error=${LOCAL}/logs/mariadb.log`,
      `--basedir=${xampp}/mysql`,
    ]);
    await waitFor(() => isUp(PORTS.db), "The database did not start.");
  }
  // Refuse to change a different MariaDB instance using the same port.
  const directory = sql("SELECT @@datadir");
  if (path.resolve(directory).toLowerCase() !== path.resolve(data).toLowerCase()) {
    fail("The database port belongs to another MariaDB instance.");
  }
  const passwords = credentials();
  const password = () => randomBytes(24).toString("base64url");
  if (!passwords.root) {
    // Each loopback account is independent. Save the new password before changing the active one.
    const hosts = sql("SELECT Host FROM mysql.user WHERE User = 'root' AND Password = ''").split(/\r?\n/);
    const current = sql("SELECT SUBSTRING_INDEX(CURRENT_USER(), '@', -1)");
    if (!hosts.includes(current) || hosts.some((host) => !/^[a-zA-Z0-9.:_-]+$/.test(host))) {
      fail("Check the local database administrator settings.");
    }
    passwords.root = password();
    // Update the account used by the launcher last.
    const changes = [...hosts.filter((host) => host !== current), current].map(
      (host) => `SET PASSWORD FOR 'root'@'${host}' = PASSWORD('${passwords.root}');`,
    );
    writeFileSync(passwordFile, JSON.stringify(passwords));
    sql(changes.join("\n"), "");
    sql("SELECT 1");
  }
  if (Boolean(passwords.owner) !== Boolean(passwords.app)) {
    fail("Local database credentials are incomplete. Restore .local/db-passwords.json before starting.");
  }
  if (!passwords.owner) {
    passwords.owner = password();
    passwords.app = password();
    // users and rights: database.md §7.1
    sql(
      ["sv_dev", "sv_test"]
        .map(
          (db) => `CREATE DATABASE IF NOT EXISTS ${db} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL ON ${db}.* TO sv_owner@localhost IDENTIFIED BY '${passwords.owner}';
GRANT SELECT, INSERT, UPDATE, DELETE ON ${db}.* TO sv_app@localhost IDENTIFIED BY '${passwords.app}';`,
        )
        .join("\n"),
    );
    writeFileSync(passwordFile, JSON.stringify(passwords));
  }
  if (!passwords.store) {
    passwords.store = password();
    writeFileSync(passwordFile, JSON.stringify(passwords));
    sql(`GRANT USAGE ON *.* TO sv_store@localhost IDENTIFIED BY '${passwords.store}';`);
  }
}

/**
 * All that the website API may do (database.md §7.1). Without cost and retailer prices, staff, purchases, payments and the
 * activity log. Of a retailer it sees only whether the account is approved, and of a variant it changes only the stock.
 * MySQL accepts these only when the tables exist, so they come after the migrations.
 */
const STORE_RIGHTS = {
  categories: "SELECT",
  brands: "SELECT",
  products: "SELECT",
  product_variants:
    "SELECT (id, productId, sku, label, options, mrpPaise, customerPricePaise, stockOnHand, lowStockLevel, sortOrder, isActive), UPDATE (stockOnHand)",
  product_images: "SELECT",
  product_specs: "SELECT",
  uploads: "SELECT (id, storageKey)",
  settings: "SELECT",
  users: "SELECT, INSERT, UPDATE",
  retailer_profiles: "SELECT (userId, status)",
  user_sessions: "SELECT, INSERT, UPDATE",
  addresses: "SELECT, INSERT, UPDATE, DELETE",
  orders: "SELECT, INSERT, UPDATE",
  order_items: "SELECT, INSERT",
  order_events: "SELECT, INSERT",
  stock_movements: "INSERT",
  document_sequences: "SELECT, UPDATE",
  enquiries: "INSERT",
  rate_limits: "SELECT, INSERT, UPDATE",
  idempotency_keys: "SELECT, INSERT, UPDATE",
};

async function grants() {
  if (!(await isUp(PORTS.db))) fail("Start the database first: node scripts/local.mjs start");
  if (!credentials().store) fail("The website's database user is missing. Run: node scripts/local.mjs start");
  const rights = Object.entries(STORE_RIGHTS).map(([table, right]) => `GRANT ${right} ON sv_dev.${table} TO sv_store@localhost;`);
  sql(rights.join("\n"));
  console.log("The website's database user has its rights.");
}

function writeConfig(name, origin, user, password) {
  const file = `${ROOT}/backend/${name}`;
  if (existsSync(file)) return;
  const values = {
    APP_ENV: "local",
    APP_ORIGIN: origin,
    DB_HOST: "127.0.0.1",
    DB_PORT: PORTS.db,
    DB_NAME: "sv_dev",
    DB_USER: user,
    DB_PASSWORD: password,
    OTP_SECRET: randomBytes(32).toString("base64url"),
    STORAGE_DIR: `${ROOT}/backend/storage`,
    MEDIA_DIR: `${ROOT}/backend/public/media`,
    SEED_OWNER_EMAIL: "owner@example.com",
    SEED_OWNER_NAME: "Owner",
    LOG_LEVEL: "debug",
  };
  const lines = Object.entries(values).map(([key, value]) => `    '${key}' => ${JSON.stringify(value)},`);
  writeFileSync(file, `<?php\n// Made by scripts/local.mjs for this PC. Every key: config.example.php\nreturn [\n${lines.join("\n")}\n];\n`);
  console.log(`Wrote backend/${name} for this PC.`);
}

// ---- commands ----

/** Whether the Apache in our PID file is running, so another program's port is not taken for ours. */
function ownsApache() {
  const pidFile = `${LOCAL}/httpd.pid`;
  return existsSync(pidFile) && isRunning(Number(readFileSync(pidFile, "utf8")));
}

async function start() {
  writeSettings();
  await startDatabase();
  const { app, store } = credentials();
  writeConfig("config.php", "http://localhost:3200", "sv_app", app);
  writeConfig("config.website.php", "http://localhost:3100", "sv_store", store);
  // an Apache from before the website API existed doesn't know its port
  if (ownsApache() && (await isUp(PORTS.dev)) && !(await isUp(PORTS.website))) await stopApache();
  if (!(await isUp(PORTS.dev))) {
    const check = run(`${xampp}/apache/bin/httpd.exe`, ["-t", "-f", `${LOCAL}/httpd.conf`]);
    if (check.status !== 0) fail(`Apache's settings are wrong:\n${check.stderr}`);
    detached(`${xampp}/apache/bin/httpd.exe`, ["-f", `${LOCAL}/httpd.conf`]);
    await waitFor(() => isUp(PORTS.dev), "Apache did not start.");
  } else if (!ownsApache()) {
    fail(`Port ${PORTS.dev} is used by another program. Close it, or change PORTS.dev in scripts/local.mjs and the port in frontend/next.config.ts.`);
  }
  console.log(`  API:        http://localhost:${PORTS.dev}/api/v1/health`);
  console.log(`  Website API: http://localhost:${PORTS.website}/api/v1/health`);
  console.log(`  phpMyAdmin: http://localhost:${PORTS.dev}/phpmyadmin/  (this PC only)`);
}

async function stopApache() {
  const pidFile = `${LOCAL}/httpd.pid`;
  const pid = Number(readFileSync(pidFile, "utf8"));
  run("taskkill", ["/PID", pid, "/T", "/F"]);
  await waitFor(() => !isRunning(pid), "Apache did not stop.");
  rmSync(pidFile, { force: true });
}

async function stop() {
  if (existsSync(`${LOCAL}/httpd.pid`) && (await isUp(PORTS.dev))) await stopApache();
  if (existsSync(`${data}/mysql`) && (await isUp(PORTS.db))) {
    const pid = Number(readFileSync(`${data}/${readdirSync(data).find((name) => name.endsWith(".pid"))}`, "utf8"));
    const args = ["--no-defaults", "-h127.0.0.1", `-P${PORTS.db}`, "-uroot", "shutdown"];
    run(`${xampp}/mysql/bin/mysqladmin.exe`, args, { env: rootEnv() });
    // not only until the port closes: it still writes for a second, and a new start must not get in between
    await waitFor(() => !isRunning(pid), "The database did not stop.");
  }
  console.log("Apache and the database are stopped.");
}

function php(args, cwd = process.cwd()) {
  if (!existsSync(`${LOCAL}/php.ini`)) writeSettings();
  const owner = existsSync(passwordFile) ? JSON.parse(readFileSync(passwordFile, "utf8")).owner : "";
  const result = spawnSync(`${xampp}/php/php.exe`, ["-d", "display_errors=stderr", ...args], {
    stdio: "inherit",
    windowsHide: true,
    cwd,
    env: { ...env, DB_OWNER_PASSWORD: owner },
  });
  process.exitCode = result.status ?? 1;
}

async function composer(args) {
  const phar = `${LOCAL}/composer.phar`;
  if (!existsSync(phar)) {
    mkdirSync(LOCAL, { recursive: true });
    const url = "https://getcomposer.org/download/latest-stable/composer.phar";
    const get = async (u) => {
      const response = await fetch(u);
      if (!response.ok) fail(`Composer could not be downloaded (${response.status}).`);
      return Buffer.from(await response.arrayBuffer());
    };
    const [file, sum] = await Promise.all([get(url), get(`${url}.sha256sum`)]);
    if (createHash("sha256").update(file).digest("hex") !== sum.toString().slice(0, 64)) {
      fail("Composer was not downloaded correctly. Try again.");
    }
    writeFileSync(phar, file);
  }
  php([phar, ...args], `${ROOT}/backend`);
}

/** public_html = the built site + backend/public; public_html-app = the rest of backend/ (backend.md §16). */
function site() {
  if (!existsSync(`${ROOT}/frontend/out/index.html`)) fail("Build the site first: npm run build in frontend/.");
  const target = `${LOCAL}/site`;
  rmSync(`${target}/public_html`, { recursive: true, force: true });
  cpSync(`${ROOT}/frontend/out`, `${target}/public_html`, { recursive: true });
  cpSync(`${ROOT}/backend/public`, `${target}/public_html`, { recursive: true });
  if (!existsSync(`${target}/public_html-app`)) symlinkSync(`${ROOT}/backend`, `${target}/public_html-app`, "junction");
  console.log(`  Built site: http://localhost:${PORTS.site}/`);

  if (!existsSync(`${ROOT}/storefront/out/index.html`)) return console.log("  The website isn't built yet: npm run build in storefront/.");
  const shop = `${target}/website`;
  // links first: what they point to must never be deleted with the folder
  for (const link of ["backend", "media"]) if (existsSync(`${shop}/${link}`)) unlinkSync(`${shop}/${link}`);
  rmSync(shop, { recursive: true, force: true });
  cpSync(`${ROOT}/storefront/out`, shop, { recursive: true });
  cpSync(`${ROOT}/backend/public-website`, shop, { recursive: true });
  cpSync(`${ROOT}/scripts/live/website.htaccess`, `${shop}/.htaccess`);
  symlinkSync(`${ROOT}/backend`, `${shop}/backend`, "junction");
  symlinkSync(`${ROOT}/backend/public/media`, `${shop}/media`, "junction");
  console.log(`  Built website: http://localhost:${PORTS.shop}/`);
}

const [command, ...args] = process.argv.slice(2);
if (command === "start") await start();
else if (command === "stop") await stop();
else if (command === "grants") await grants();
else if (command === "php") php(args);
else if (command === "composer") await composer(args);
else if (command === "site") site();
else fail("Usage: node scripts/local.mjs start | stop | grants | php <file> | composer <command> | site");
