// Generates the PWA and Apple touch icons and src/app/favicon.ico from src/app/icon.svg. Run once after changing the logo:
//   node scripts/make-icons.mjs
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const svg = await readFile(new URL("../src/app/icon.svg", import.meta.url));
const out = (name) => new URL(`../public/icons/${name}`, import.meta.url).pathname;
const background = { r: 250, g: 250, b: 249, alpha: 1 }; // --background (#FAFAF9)

async function padded(size, scale, file) {
  const inner = Math.round(size * scale);
  const logo = await sharp(svg, { density: 1024 }).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toFile(out(file));
}

for (const size of [192, 512]) {
  await sharp(svg, { density: 1024 }).resize(size, size).png().toFile(out(`icon-${size}.png`));
}
// Maskable icons keep the logo inside the 80% safe zone.
await padded(512, 0.6, "maskable-512.png");
await padded(180, 0.75, "apple-touch-icon.png");
// favicon.ico: 16, 32 and 48 px PNGs inside an ICO container.
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map((size) => sharp(svg, { density: 512 }).resize(size, size).png().toBuffer()));
const header = Buffer.alloc(6);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = pngs.map((png, index) => {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(sizes[index], 0);
  entry.writeUInt8(sizes[index], 1);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += png.length;
  return entry;
});
await writeFile(new URL("../src/app/favicon.ico", import.meta.url), Buffer.concat([header, ...entries, ...pngs]));
console.log("icons written to public/icons/ and src/app/favicon.ico");
