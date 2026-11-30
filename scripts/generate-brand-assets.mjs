import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const original = "docs/Logo.jpeg";
await mkdir("public/brand", { recursive: true });
await sharp(original).extract({ left: 205, top: 241, width: 256, height: 256 }).png().toFile("public/brand/monogram.png");
const lockup = await sharp(original).extract({ left: 52, top: 245, width: 548, height: 375 }).resize(680).toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#000" } })
  .composite([{ input: lockup, gravity: "center" }]).jpeg({ quality: 89 }).toFile("src/app/opengraph-image.jpg");
const icon = size => sharp("src/app/icon.svg", { density: 288 }).resize(size, size).png().toBuffer();
await writeFile("src/app/apple-icon.png", await icon(180));
const sizes = [16, 32, 48, 64], images = await Promise.all(sizes.map(icon));
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
for (const [i, size] of sizes.entries()) {
  const entry = 6 + i * 16;
  header[entry] = header[entry + 1] = size;
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(images[i].length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += images[i].length;
}
await writeFile("src/app/favicon.ico", Buffer.concat([header, ...images]));
