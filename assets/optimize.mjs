import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rawDir = path.resolve(__dirname, 'raw');
const outDirs = [
  path.resolve(__dirname, '../apps/community/public/assets'),
  path.resolve(__dirname, '../apps/liveops/public/assets'),
];

for (const dir of outDirs) {
  fs.mkdirSync(dir, { recursive: true });
}

const files = fs.readdirSync(rawDir).filter((f) => f.endsWith('.png'));
const manifest = {};

for (const file of files) {
  const stem = file.replace(/\.png$/, '');
  const inputPath = path.join(rawDir, file);
  const isCharacterOrIcon = stem.startsWith('char_') || stem.startsWith('reward_') || stem.startsWith('icon_');
  const resizeOpts = isCharacterOrIcon ? { width: 192, height: 192, fit: 'contain' } : undefined;

  const img = sharp(inputPath).median(3);
  const resized = resizeOpts ? img.resize(resizeOpts) : img;

  const webpBuf = await resized.clone().webp({ quality: 84, effort: 5 }).toBuffer();
  const avifBuf = await resized.clone().avif({ quality: 62, effort: 4 }).toBuffer();
  const pngBuf = await resized.clone().png({ compressionLevel: 9, palette: true }).toBuffer();

  for (const dir of outDirs) {
    fs.writeFileSync(path.join(dir, `${stem}.webp`), webpBuf);
    fs.writeFileSync(path.join(dir, `${stem}.avif`), avifBuf);
    fs.writeFileSync(path.join(dir, `${stem}.png`), pngBuf);
  }

  manifest[stem] = {
    webp: `/assets/${stem}.webp`,
    avif: `/assets/${stem}.avif`,
    png: `/assets/${stem}.png`,
    bytes: { webp: webpBuf.length, avif: avifBuf.length, png: pngBuf.length },
  };
}

for (const dir of outDirs) {
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

console.log(`Optimized ${files.length} Blender assets into WebP, AVIF, and PNG.`);
