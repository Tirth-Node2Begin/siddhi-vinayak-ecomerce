"use client";

/** The sizes that the CRM makes of every upload: backend/src/Services/UploadService.php. */
const UPLOADS = [320, 640, 960, 1600];
/** The sizes of the site's own photos: `npm run photos` makes them from public/images/*.jpg. */
const OWN = [640, 1280, 1920];

/** Tells next/image which file to take. The website has no program that shrinks photos on the way. */
export default function photo({ src, width }: { src: string; width: number }) {
  const fit = (sizes: number[]) => sizes.find((size) => size >= width) ?? sizes.at(-1);
  if (src.startsWith("/media/")) return src.replace(/(?:-960)?\.webp$/, `-${fit(UPLOADS)}.webp`);
  return src.replace(/\.jpg$/, `-${fit(OWN)}.webp`);
}
