// Starts the website: node app.js, with Node.js 24. In cPanel's "Setup Node.js App" this is the startup file.
// The settings are in .env. Visitors reach it through .htaccess.
const fs = require("node:fs");
const path = require("node:path");

const here = (...parts) => path.join(__dirname, ...parts);
const env = process.env;
process.loadEnvFile(here(".env"));
// Only PHP needs these two
delete env.DB_PASSWORD;
delete env.OTP_SECRET;
env.HOSTNAME = "127.0.0.1";
env.DATA_DIR ||= here("data");
env.API_ORIGIN ||= env.APP_ORIGIN;

// Product photos belong to the CRM. The website shows the same files through a link.
const photos = env.MEDIA_DIR || here("../crm-live/media");
if (!fs.existsSync(here("media"))) {
  if (fs.existsSync(photos)) fs.symlinkSync(path.resolve(photos), here("media"), "junction");
  else console.error("No product photos: set MEDIA_DIR in .env to the media folder of the CRM.");
}

// The build writes the address of the API into this file. Here it becomes the one from .env.
const routes = here("server/.next/routes-manifest.json");
const built = fs.readFileSync(routes, "utf8");
const current = built.replace(/("destination":\s*")https?:\/\/[^/"]+/g, (_, start) => start + env.API_ORIGIN);
if (current !== built) fs.writeFileSync(routes, current);

require("./server/server.js");
