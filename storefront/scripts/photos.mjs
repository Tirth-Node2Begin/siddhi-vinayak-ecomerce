// Makes the sizes of the site's own photos: public/images/x.jpg → x-640.webp, x-1280.webp and x-1920.webp.
// Run `npm run photos` after adding or changing one. src/lib/photo.ts picks the size.
import { readdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const folder = path.resolve(import.meta.dirname, "../public/images");
for (const name of readdirSync(folder).filter((file) => file.endsWith(".jpg"))) {
  for (const width of [640, 1280, 1920]) {
    await sharp(path.join(folder, name)).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 76 }).toFile(path.join(folder, name.replace(/\.jpg$/, `-${width}.webp`)));
  }
}
