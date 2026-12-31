import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MINI_VERSE = path.resolve(__dirname, '../../Mini-Verse');
const RAW_DIR = path.resolve(__dirname, 'raw');
const SFX_DIRS = [
  path.resolve(__dirname, '../apps/community/public/sfx'),
  path.resolve(__dirname, '../apps/liveops/public/sfx'),
];

fs.mkdirSync(RAW_DIR, { recursive: true });
for (const dir of SFX_DIRS) {
  fs.mkdirSync(dir, { recursive: true });
}

if (!fs.existsSync(MINI_VERSE)) {
  throw new Error(`Mini-Verse repository not found at ${MINI_VERSE}`);
}

// 1. Official 30-character active RosterDatabase.asset list (6 Champions + 24 Myths)
const ROSTER_IDS = [
  // Champions (6)
  'artemis',
  'ares',
  'athena',
  'empusa',
  'murugan',
  'yama',
  // Myths (24)
  'atalanta',
  'heimdall',
  'achilles',
  'odin',
  'loki',
  'hades',
  'valkyrie',
  'asclepius',
  'cupid',
  'cyclops',
  'talos',
  'thor',
  'karuppan',
  'lancelot',
  'arjuna',
  'sekhmet',
  'hercules',
  'ra',
  'skadi',
  'shango',
  'agni',
  'hel',
  'gilgamesh',
  'surtr',
];

let copied = 0;
for (const id of ROSTER_IDS) {
  const src = path.join(MINI_VERSE, 'Assets/MiniMyths/Art/UI/Portraits', `portrait_${id}.png`);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing Mini-Verse portrait: ${src}`);
  }
  fs.copyFileSync(src, path.join(RAW_DIR, `char_${id}.png`));
  copied++;
}

// Remove obsolete placeholder portrait (zeus was replaced by true 30-character roster)
const obsoleteZeus = path.join(RAW_DIR, 'char_zeus.png');
if (fs.existsSync(obsoleteZeus)) {
  fs.unlinkSync(obsoleteZeus);
}

// 2. Authentic rewards, boxes, banners & UI sprites
const SPRITE_MAP = [
  ['Assets/MiniMyths/Art/UI/Results/reward_gold.png', 'reward_gold.png'],
  ['Assets/MiniMyths/Art/UI/Results/reward_moondust.png', 'reward_moondust.png'],
  ['Assets/MiniMyths/Art/UI/Results/reward_stardust.png', 'reward_stardust.png'],
  ['Assets/MiniMyths/Art/UI/Results/reward_sundust.png', 'reward_sundust.png'],
  ['Assets/MiniMyths/Art/UI/Results/box_olympus.png', 'reward_myth_box.png'],
  ['Assets/MiniMyths/Art/UI/Results/box_olympus.png', 'box_olympus.png'],
  ['Assets/MiniMyths/Art/UI/Results/box_royal.png', 'box_royal.png'],
  ['Assets/MiniMyths/Art/UI/Results/box_crystal.png', 'box_crystal.png'],
  ['Assets/MiniMyths/Art/UI/Results/box_stone.png', 'box_stone.png'],
  ['Assets/MiniMyths/Art/UI/Results/box_wooden.png', 'box_wooden.png'],
  ['Assets/MiniMyths/Art/UI/Results/card_back.png', 'card_back.png'],
  ['Assets/MiniMyths/Art/UI/Results/banner_victory.png', 'banner_victory.png'],
  ['Assets/MiniMyths/Art/UI/Results/laurel_frame.png', 'laurel_frame.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_temple.png', 'icon_temple.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_cards.png', 'icon_cards.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_crown.png', 'icon_crown.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_helmet.png', 'icon_helmet.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_trophy.png', 'icon_trophy.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_swords.png', 'icon_swords.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_blessing.png', 'icon_blessing.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_blessing.png', 'icon_flame.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_shield.png', 'icon_shield.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_scroll.png', 'icon_scroll.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_laurel.png', 'icon_laurel.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_lock.png', 'icon_lock.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_check.png', 'icon_check.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_upgrade.png', 'icon_arrow_up.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_arrow_down.png', 'icon_arrow_down.png'],
  ['Assets/MiniMyths/Art/UI/Icons/icon_pattern_laurel.png', 'icon_pattern_laurel.png'],
];

for (const [relSrc, destName] of SPRITE_MAP) {
  const src = path.join(MINI_VERSE, relSrc);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(RAW_DIR, destName));
    copied++;
  } else if (destName !== 'icon_shield.png') {
    console.warn(`Optional sprite not found: ${src}`);
  }
}

// 3. Transcode authentic game WAV SFX -> crisp compact mono MP3 clips
const SFX_MAP = {
  button_press: 'ui_click.wav',
  tab_switch: 'whoosh_1.wav',
  modal_open: 'whoosh_1.wav',
  modal_close: 'whoosh_2.wav',
  vote_select: 'card_pick_1.wav',
  vote_submit: 'card_reveal_1.wav',
  chest_tap: 'box_tap1.wav',
  chest_open: 'chest_open.wav',
  chest_burst: 'box_burst.wav',
  reward_claim: 'coins.wav',
  success_chime: 'confetti.wav',
  error_buzz: 'invalid.wav',
};

let encodedSfx = 0;
for (const [outKey, wavName] of Object.entries(SFX_MAP)) {
  const wavPath = path.join(MINI_VERSE, 'Assets/MiniMyths/Audio/Generated', wavName);
  if (!fs.existsSync(wavPath)) {
    throw new Error(`Missing Mini-Verse SFX: ${wavPath}`);
  }
  const tmpOut = path.join(SFX_DIRS[0], `${outKey}.mp3`);
  execFileSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-i', wavPath, '-ac', '1', '-ar', '24000', '-b:a', '64k', tmpOut],
    { stdio: 'pipe' }
  );
  for (let i = 1; i < SFX_DIRS.length; i++) {
    fs.copyFileSync(tmpOut, path.join(SFX_DIRS[i], `${outKey}.mp3`));
  }
  encodedSfx++;
}

console.log(`Synced ${copied} authentic Mini-Verse sprites and ${encodedSfx} MP3 SFX clips.`);
