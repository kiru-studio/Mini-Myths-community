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

// Clean stale Zeus assets if present in output directories
for (const dir of outDirs) {
  for (const ext of ['png', 'webp', 'avif']) {
    const stale = path.join(dir, `char_zeus.${ext}`);
    if (fs.existsSync(stale)) fs.unlinkSync(stale);
  }
}

const files = fs.readdirSync(rawDir).filter((f) => f.endsWith('.png'));
const manifest = {};

for (const file of files) {
  const stem = file.replace(/\.png$/, '');
  const inputPath = path.join(rawDir, file);
  const isCharacterOrIcon =
    stem.startsWith('char_') ||
    stem.startsWith('reward_') ||
    stem.startsWith('icon_') ||
    stem.startsWith('box_') ||
    stem.startsWith('stat_');
  const isCrest = stem.startsWith('crest_');
  const isEnvBg = stem.startsWith('env_bg_');
  const isWideUi = stem === 'banner_victory' || stem === 'laurel_frame' || stem === 'card_back';

  let img = sharp(inputPath);
  if (isCharacterOrIcon) {
    const size = stem.startsWith('box_') ? 256 : stem.startsWith('reward_') ? 224 : stem.startsWith('stat_') ? 96 : 192;
    img = img.resize({ width: size, height: size, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } });
  } else if (isCrest) {
    img = img.resize({ width: 280, height: 192, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } });
  } else if (isEnvBg) {
    img = img.resize({ width: 540, height: 405, fit: 'cover' });
  } else if (isWideUi) {
    img = img.resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true });
  } else if (stem.startsWith('creator_')) {
    img = img.resize({ width: 640, height: 360, fit: 'cover' });
  } else if (stem.startsWith('banner_')) {
    img = img.resize({ width: 960, height: 510, fit: 'cover' });
  }

  const webpBuf = await img.clone().webp({ quality: isEnvBg ? 74 : 86, effort: 5 }).toBuffer();
  const avifBuf = await img.clone().avif({ quality: isEnvBg ? 52 : 64, effort: 4 }).toBuffer();
  const pngBuf = await img.clone().png({ compressionLevel: 9, palette: true }).toBuffer();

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

console.log(`Optimized ${files.length} Mini Myths assets into WebP, AVIF, and PNG.`);
