import type {
  ActivePollResponse,
  AnnouncementDetail,
  AnnouncementSummary,
  BalanceReportsResponse,
  BalanceVoteStatus,
  BootstrapResponse,
  Character,
  ClaimMilestoneResponse,
  CreatorCategory,
  CreatorVideo,
  CreatorVideosResponse,
  FeedbackResponse,
  NewsListResponse,
  NotificationSummary,
  PlayerContributionResponse,
  PollArchiveResponse,
  RedeemCodeResponse,
  RosterResponse,
  SeasonalEventResponse,
  SupportedLocale,
  WeeklyCalendarResponse,
} from '@minimyths/contracts';

const STORAGE_KEY = 'mm_standalone_mock_state_v2';

export type MockScenario = 'active' | 'ready_box' | 'ineligible' | 'grace_period' | 'offline_error';

interface MockPersistedState {
  locale: SupportedLocale;
  scenario: MockScenario;
  readAnnouncements: string[];
  readCreatorVideos: string[];
  dailyVote: { buffCharacterId: string; nerfCharacterId: string } | null;
  pollVoteOptionId: string | null;
  claimedMilestones: string[];
  redeemedCodes: string[];
}

function defaultState(): MockPersistedState {
  return {
    locale: 'en',
    scenario: 'active',
    readAnnouncements: [],
    readCreatorVideos: [],
    dailyVote: null,
    pollVoteOptionId: null,
    claimedMilestones: [],
    redeemedCodes: [],
  };
}

export function isStandaloneDebugMode(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const flag = params.get('debug');
  return (
    flag === '1' ||
    flag === 'true' ||
    window.location.pathname === '/debug' ||
    window.location.pathname === '/debug/'
  );
}

function loadState(): MockPersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw
      ? { ...defaultState(), ...(JSON.parse(raw) as Partial<MockPersistedState>) }
      : defaultState();
    if (!isStandaloneDebugMode()) {
      return { ...parsed, locale: 'en', scenario: 'active' };
    }
    return parsed;
  } catch {
    return defaultState();
  }
}

function saveState(state: MockPersistedState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota restrictions
  }
}

export function resetStandaloneMockState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getStandaloneMockScenario(): MockScenario {
  return loadState().scenario;
}

export function setStandaloneMockScenario(scenario: MockScenario): void {
  const next = loadState();
  next.scenario = scenario;
  if (scenario === 'ready_box' || scenario === 'grace_period') {
    next.claimedMilestones = ['s1_gold_500'];
  } else {
    next.claimedMilestones = [];
  }
  saveState(next);
}

export function simulateStandaloneDailyReset(): void {
  const next = loadState();
  next.dailyVote = null;
  saveState(next);
}

// Authentic 30-character active roster matching Mini-Verse Data/RosterDatabase.asset (6 Champions + 24 Myths)
const ROSTER: Character[] = [
  // Champions (tier 0)
  { id: 'athena', slug: 'athena', name: 'Athena', role: 'Champion', mythology: 'Greek', portraitUrl: '/assets/char_athena.png', portraitWebpUrl: '/assets/char_athena.webp', portraitAvifUrl: '/assets/char_athena.avif', accentColor: '#4287f5', tagline: 'Goddess of wisdom. Guards the line behind her owl shield.' },
  { id: 'ares', slug: 'ares', name: 'Ares', role: 'Champion', mythology: 'Greek', portraitUrl: '/assets/char_ares.png', portraitWebpUrl: '/assets/char_ares.webp', portraitAvifUrl: '/assets/char_ares.avif', accentColor: '#d93829', tagline: 'God of war. Charges in with his broad sword.' },
  { id: 'artemis', slug: 'artemis', name: 'Artemis', role: 'Champion', mythology: 'Greek', portraitUrl: '/assets/char_artemis.png', portraitWebpUrl: '/assets/char_artemis.webp', portraitAvifUrl: '/assets/char_artemis.avif', accentColor: '#2ea371', tagline: 'Huntress of the moon. Picks off enemies from the back line.' },
  { id: 'empusa', slug: 'empusa', name: 'Empusa', role: 'Champion', mythology: 'Greek', portraitUrl: '/assets/char_empusa.png', portraitWebpUrl: '/assets/char_empusa.webp', portraitAvifUrl: '/assets/char_empusa.avif', accentColor: '#9b3a72', tagline: 'Night spirit with one leg of bronze. Tears into her prey.' },
  { id: 'murugan', slug: 'murugan', name: 'Murugan', role: 'Champion', mythology: 'Hindu', portraitUrl: '/assets/char_murugan.png', portraitWebpUrl: '/assets/char_murugan.webp', portraitAvifUrl: '/assets/char_murugan.avif', accentColor: '#24b47e', tagline: 'Commander of the gods. Hurls his holy spear, the Vel.' },
  { id: 'yama', slug: 'yama', name: 'Yama', role: 'Champion', mythology: 'Hindu', portraitUrl: '/assets/char_yama.png', portraitWebpUrl: '/assets/char_yama.webp', portraitAvifUrl: '/assets/char_yama.avif', accentColor: '#56418c', tagline: 'Lord of the dead. His mace ends every argument.' },
  // Myths (tier 1)
  { id: 'hercules', slug: 'hercules', name: 'Hercules', role: 'Myth', mythology: 'Roman', portraitUrl: '/assets/char_hercules.png', portraitWebpUrl: '/assets/char_hercules.webp', portraitAvifUrl: '/assets/char_hercules.avif', accentColor: '#f2aa24', tagline: 'The strongest of all heroes. Needs no weapon but his fists.' },
  { id: 'agni', slug: 'agni', name: 'Agni', role: 'Myth', mythology: 'Hindu', portraitUrl: '/assets/char_agni.png', portraitWebpUrl: '/assets/char_agni.webp', portraitAvifUrl: '/assets/char_agni.avif', accentColor: '#e85527', tagline: 'God of fire. Throws the sacred flame into the crowd.' },
  { id: 'skadi', slug: 'skadi', name: 'Skadi', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_skadi.png', portraitWebpUrl: '/assets/char_skadi.webp', portraitAvifUrl: '/assets/char_skadi.avif', accentColor: '#45b6f7', tagline: 'Goddess of winter and the hunt. Shoots from afar.' },
  { id: 'surtr', slug: 'surtr', name: 'Surtr', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_surtr.png', portraitWebpUrl: '/assets/char_surtr.webp', portraitAvifUrl: '/assets/char_surtr.avif', accentColor: '#d94c1a', tagline: 'Fire giant of Muspelheim. Devastating molten strikes.' },
  { id: 'ra', slug: 'ra', name: 'Ra', role: 'Myth', mythology: 'Egyptian', portraitUrl: '/assets/char_ra.png', portraitWebpUrl: '/assets/char_ra.webp', portraitAvifUrl: '/assets/char_ra.avif', accentColor: '#f5b82e', tagline: 'The sun itself. Builds relentless radiant heat.' },
  { id: 'loki', slug: 'loki', name: 'Loki', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_loki.png', portraitWebpUrl: '/assets/char_loki.webp', portraitAvifUrl: '/assets/char_loki.avif', accentColor: '#37b864', tagline: 'The trickster god. Strikes fast with two daggers.' },
  { id: 'hel', slug: 'hel', name: 'Hel', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_hel.png', portraitWebpUrl: '/assets/char_hel.webp', portraitAvifUrl: '/assets/char_hel.avif', accentColor: '#865cd6', tagline: 'Queen of the Norse underworld. Commands risen allies.' },
  { id: 'thor', slug: 'thor', name: 'Thor', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_thor.png', portraitWebpUrl: '/assets/char_thor.webp', portraitAvifUrl: '/assets/char_thor.avif', accentColor: '#e0632b', tagline: 'God of thunder. Calls lightning down with his hammer.' },
  { id: 'odin', slug: 'odin', name: 'Odin', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_odin.png', portraitWebpUrl: '/assets/char_odin.webp', portraitAvifUrl: '/assets/char_odin.avif', accentColor: '#2d61b8', tagline: 'The one-eyed Allfather. Throws his spear from range.' },
  { id: 'achilles', slug: 'achilles', name: 'Achilles', role: 'Myth', mythology: 'Greek', portraitUrl: '/assets/char_achilles.png', portraitWebpUrl: '/assets/char_achilles.webp', portraitAvifUrl: '/assets/char_achilles.avif', accentColor: '#e0a31e', tagline: 'Hero of the Trojan War. Strikes hard with his golden blade.' },
  { id: 'atalanta', slug: 'atalanta', name: 'Atalanta', role: 'Myth', mythology: 'Greek', portraitUrl: '/assets/char_atalanta.png', portraitWebpUrl: '/assets/char_atalanta.webp', portraitAvifUrl: '/assets/char_atalanta.avif', accentColor: '#3fa857', tagline: 'The swift huntress. Reliable ranged precision.' },
  { id: 'heimdall', slug: 'heimdall', name: 'Heimdall', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_heimdall.png', portraitWebpUrl: '/assets/char_heimdall.webp', portraitAvifUrl: '/assets/char_heimdall.avif', accentColor: '#d9b02e', tagline: 'Watchman of the gods. Holds the front line.' },
  { id: 'hades', slug: 'hades', name: 'Hades', role: 'Myth', mythology: 'Greek', portraitUrl: '/assets/char_hades.png', portraitWebpUrl: '/assets/char_hades.webp', portraitAvifUrl: '/assets/char_hades.avif', accentColor: '#52427a', tagline: 'Ruler of the underworld. Surprises from beneath the arena.' },
  { id: 'valkyrie', slug: 'valkyrie', name: 'Valkyrie', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_valkyrie.png', portraitWebpUrl: '/assets/char_valkyrie.webp', portraitAvifUrl: '/assets/char_valkyrie.avif', accentColor: '#4f95e8', tagline: 'Chooser of the fallen. Sweeps the line with her great axe.' },
  { id: 'asclepius', slug: 'asclepius', name: 'Asclepius', role: 'Myth', mythology: 'Greek', portraitUrl: '/assets/char_asclepius.png', portraitWebpUrl: '/assets/char_asclepius.webp', portraitAvifUrl: '/assets/char_asclepius.avif', accentColor: '#28b087', tagline: 'God of medicine. Keeps allies standing from behind.' },
  { id: 'cupid', slug: 'cupid', name: 'Cupid', role: 'Myth', mythology: 'Roman', portraitUrl: '/assets/char_cupid.png', portraitWebpUrl: '/assets/char_cupid.webp', portraitAvifUrl: '/assets/char_cupid.avif', accentColor: '#e35478', tagline: 'The little god of love. Fires rapid heart arrows.' },
  { id: 'cyclops', slug: 'cyclops', name: 'Cyclops', role: 'Myth', mythology: 'Greek', portraitUrl: '/assets/char_cyclops.png', portraitWebpUrl: '/assets/char_cyclops.webp', portraitAvifUrl: '/assets/char_cyclops.avif', accentColor: '#7c8b99', tagline: 'One-eyed giant. Tough frontline boulder thrower.' },
  { id: 'talos', slug: 'talos', name: 'Talos', role: 'Myth', mythology: 'Greek', portraitUrl: '/assets/char_talos.png', portraitWebpUrl: '/assets/char_talos.webp', portraitAvifUrl: '/assets/char_talos.avif', accentColor: '#c47c2b', tagline: 'Bronze giant built to guard Crete. Crushing greatsword swings.' },
  { id: 'karuppan', slug: 'karuppan', name: 'Karuppan', role: 'Myth', mythology: 'Hindu', portraitUrl: '/assets/char_karuppan.png', portraitWebpUrl: '/assets/char_karuppan.webp', portraitAvifUrl: '/assets/char_karuppan.avif', accentColor: '#b8532a', tagline: 'Guardian of the village. Charges forth on his white steed.' },
  { id: 'arjuna', slug: 'arjuna', name: 'Arjuna', role: 'Myth', mythology: 'Hindu', portraitUrl: '/assets/char_arjuna.png', portraitWebpUrl: '/assets/char_arjuna.webp', portraitAvifUrl: '/assets/char_arjuna.avif', accentColor: '#2b95cc', tagline: 'The archer who never misses. Fires arrows of divine light.' },
  { id: 'sekhmet', slug: 'sekhmet', name: 'Sekhmet', role: 'Myth', mythology: 'Egyptian', portraitUrl: '/assets/char_sekhmet.png', portraitWebpUrl: '/assets/char_sekhmet.webp', portraitAvifUrl: '/assets/char_sekhmet.avif', accentColor: '#de8b22', tagline: 'Lioness of war and healing. Commands the front line.' },
  { id: 'lancelot', slug: 'lancelot', name: 'Lancelot', role: 'Myth', mythology: 'Arthurian', portraitUrl: '/assets/char_lancelot.png', portraitWebpUrl: '/assets/char_lancelot.webp', portraitAvifUrl: '/assets/char_lancelot.avif', accentColor: '#3d79d1', tagline: 'First knight of the Round Table. Unstoppable lance charge.' },
  { id: 'gilgamesh', slug: 'gilgamesh', name: 'Gilgamesh', role: 'Myth', mythology: 'Mesopotamian', portraitUrl: '/assets/char_gilgamesh.png', portraitWebpUrl: '/assets/char_gilgamesh.webp', portraitAvifUrl: '/assets/char_gilgamesh.avif', accentColor: '#c98820', tagline: 'Giant king of Uruk. Shakes the arena on landing.' },
  { id: 'shango', slug: 'shango', name: 'Shango', role: 'Myth', mythology: 'Yoruba', portraitUrl: '/assets/char_shango.png', portraitWebpUrl: '/assets/char_shango.webp', portraitAvifUrl: '/assets/char_shango.avif', accentColor: '#d64324', tagline: 'King of thunder and fire. Returning double axe.' },
];

const ANNOUNCEMENT_SEED = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    slug: 'a-new-age-of-myths',
    category: 'season' as const,
    heroImageUrl: '/assets/banner_age_of_myths.png',
    heroWebpUrl: '/assets/banner_age_of_myths.webp',
    heroAvifUrl: '/assets/banner_age_of_myths.avif',
    heroAccent: '#2f6cc0',
    pinned: true,
    priority: 300,
    daysAgo: 1,
    tags: ['Season 1', 'United Pantheons'],
    translations: {
      en: {
        title: 'A NEW AGE OF MYTHS',
        summary: 'United Pantheons arrives with seasonal community milestones and balance voting.',
        bodyMarkdown:
          'Welcome to **Season 1: United Pantheons**! Every verified match pushes the entire realm closer to shared reward milestones.\n\n## How Collective Milestones Work\n\n- **Play any ranked or casual duel** to add verified battle credit toward the 50,000 goal.\n- Unlock at least **5 verified duels** personally to become eligible for every milestone.\n- Claim Gold, Moondust piles, and tier-scaled Mystery Boxes right inside the Olympian Arena tab.\n\n![Four Pantheons Rally for Olympus Rewards](/assets/banner_united_pantheons.png)\n\n| Milestone Tier | Realm Target | Reward |\n| --- | --- | --- |\n| Tier 1 | 15,000 Duels | 500 Gold |\n| Tier 2 | 30,000 Duels | 100 Moondust |\n| Finale | 50,000 Duels | Olympus Box |\n| Bonus | 65,000 Duels | Olympus Box |\n\n> [!DEV] Remember to cast your daily **Buff or Nerf** vote in the Divine Archives—your daily picks remain private until the monthly report publishes!\n\n::cta[Jump to Olympian Arena Events|tab:events]',
      },
      es: {
        title: 'UNA NUEVA ERA DE MITOS',
        summary: 'Llegan los Panteones Unidos con hitos de temporada y votación de balance.',
        bodyMarkdown:
          '¡Bienvenido a la **Temporada 1: Panteones Unidos**!\n\nCompleta al menos **5 duelos verificados** para reclamar Oro, Polvo Lunar y Cajas del Olimpo en la sección de Eventos.\n\n> [!DEV] Tu voto diario de Buff o Nerf permanece privado hasta el informe oficial de fin de mes.',
      },
      ta: {
        title: 'தொன்மங்களின் புதிய யுகம்',
        summary: 'புதிய பருவ சவால்கள் மற்றும் தினசரி சமநிலை வாக்கெடுப்புடன் இணைந்திருங்கள்.',
        bodyMarkdown:
          'Mini Myths **பருவம் 1**-க்கு வரவேற்கிறோம்! உலகளாவிய மோதல்களில் பங்கேற்று தங்கம், நிலவுத் தூள் மற்றும் ஒலிம்பஸ் பெட்டி வெகுமதிகளைப் பெறுங்கள்.',
      },
      hi: {
        title: 'मिथकों का नया युग',
        summary: 'यूनाइटेड पैंथियंस सीज़न और दैनिक बैलेंस वोटिंग के साथ शुरू।',
        bodyMarkdown:
          'Mini Myths **सीज़न 1** में आपका स्वागत है! सामूहिक ड्यूल पूरे करें और गोल्ड, मूनडस्ट और ओलंपस बॉक्स अनलॉक करें।',
      },
      ar: {
        title: 'عصر جديد للأساطير',
        summary: 'موسم البانثيون المتحد يصل مع جوائز مجتمعية وتصويت التوازن اليومي.',
        bodyMarkdown:
          'مرحباً بكم في **الموسم الأول**! أكمل 5 مواجهات موثقة لفتح مكافآت الذهب وغبار القمر وصندوق أوليمبوس.',
      },
    },
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    slug: 'balance-voting-rules-and-cadence',
    category: 'balance' as const,
    heroImageUrl: '/assets/banner_balance_update.png',
    heroWebpUrl: '/assets/banner_balance_update.webp',
    heroAvifUrl: '/assets/banner_balance_update.avif',
    heroAccent: '#257688',
    pinned: false,
    priority: 200,
    daysAgo: 3,
    tags: ['Balance', 'Fair Play'],
    translations: {
      en: {
        title: 'DAILY BALANCE VOTING OPEN',
        summary: 'Shape the arena meta! Monthly balance breakdowns unlock in the archive after month-end.',
        bodyMarkdown:
          'Every eligible player can nominate **1 Myth or Champion to Buff** and **1 to Nerf** once each UTC day.\n\n### Why Results Stay Blind Until Month-End\n\nTo prevent bandwagon voting and keep community sentiment authentic, live percentages stay sealed throughout the month. Once the calendar flips, full Top Buff & Top Nerf breakdowns publish directly into the **Voting Results Archive**.\n\n> [!DEV] Balance votes directly inform our live-ops designers, alongside win-rate telemetry across Mortal Realm through Olympus tiers.\n\n## Recent Meta Snapshots\n\n::balance[hercules|BUFF|Base Health|health|850 -> 980 (+15%)|Hercules struggles in fast archer openings; extra frontline durability lets his club strikes connect reliably.]\n\n::balance[loki|NERF|First Strike Burst|damage|160 -> 136 (-15%)|Backline isolations ended fights too abruptly before healers could react.]',
      },
    },
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    slug: 'season-one-victory-hunt',
    category: 'patch_notes' as const,
    heroImageUrl: '/assets/banner_season_one.png',
    heroWebpUrl: '/assets/banner_season_one.webp',
    heroAvifUrl: '/assets/banner_season_one.avif',
    heroAccent: '#6648a3',
    pinned: false,
    priority: 100,
    daysAgo: 6,
    tags: ['Patch Notes', 'v1.0'],
    translations: {
      en: {
        title: 'SEASON ONE PATCH NOTES v1.0',
        summary: 'Stat adjustments for Skadi, Surtr & Athena, Victory Hunt schedule, and cleaner matchmaking.',
        bodyMarkdown:
          'Update **v1.0** introduces crisp balance tuning across Kailasam and Olympus synergies alongside the Week 2 **Victory Hunt** celebration.\n\n## Hero & Myth Adjustments\n\n::balance[skadi|BUFF|Frost Arrow Speed|speed|1.05s -> 0.90s (+14%)|Speeding up Skadi’s draw cadence makes sustained backline pressure far smoother.]\n\n::balance[surtr|NERF|Molten Cleave Damage|damage|220 -> 195 (-11%)|Trimmed top-end cleave damage to reward timed positioning over brute frontline stacking.]\n\n::balance[athena|REWORK|Aegis Owl Counter|range|2.0 Tiles -> 2.8 Tiles (+40%)|Owl Shield reflection now pulses across adjacent frontline allies while keeping self-armor tuned.]\n\n## Weekly Event Rotation\n\n1. **Week 1 (Ended):** Crown Collection warmed up cross-pantheon draft rosters.\n2. **Week 2 (Live Now):** Victory Hunt rewards consistent wins on your Home screen track.\n3. **Week 3 (Upcoming):** Battle Marathon tests stamina across 5-Myth synergies.\n\n![Skadi vs Surtr clash in Kailasam Pass](/assets/banner_season_one.png)\n\n::video[Arena Synergy & Positioning Breakdown|/assets/creator_deck_strategy.png|https://www.youtube.com/@MiniMythsOfficial/videos]',
      },
    },
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    slug: 'dev-diary-mortal-realm-lighting',
    category: 'sneak_peek' as const,
    heroImageUrl: '/assets/creator_featured_guide.png',
    heroWebpUrl: '/assets/creator_featured_guide.webp',
    heroAvifUrl: '/assets/creator_featured_guide.avif',
    heroAccent: '#1c5a4c',
    pinned: false,
    priority: 80,
    daysAgo: 12,
    tags: ['Art Direction', 'Dev Diary'],
    translations: {
      en: {
        title: 'BEHIND THE SCENES: ARENA ART',
        summary: 'How we crafted the toy-box tabletop lighting and three Pantheon hubs for Season 1.',
        bodyMarkdown:
          'When sculpting Mini Myths models and stages, every unit silhouette must read instantaneously at mobile portrait distances.\n\n- Rounded beveled chamfers catch warm sunlight edges without harsh specular noise.\n- Distinct cool stone paths anchor foreground spell FX cleanly.\n- Community Hubs mirror our core realms: **Divine Archives**, **Creator’s Agora**, and the **Olympian Arena**.',
      },
    },
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    slug: 'pantheon-cup-community-recap',
    category: 'update' as const,
    heroImageUrl: '/assets/banner_asgard_victory.png',
    heroWebpUrl: '/assets/banner_asgard_victory.webp',
    heroAvifUrl: '/assets/banner_asgard_victory.avif',
    heroAccent: '#1a4f7a',
    pinned: false,
    priority: 60,
    daysAgo: 21,
    tags: ['Recap', 'Esports'],
    translations: {
      en: {
        title: 'WINTER PANTHEON CUP RECAP',
        summary: 'Valkyrie rush lines dominated finals, setting up Season 1 deck innovation.',
        bodyMarkdown:
          'Over **18,000 duels** were played during our invitational preview weekend! Valkyrie paired with Ra emerged as the most consistent finisher across semi-final brackets.\n\n| Placement | Featured Captain | Win Rate |\n| --- | --- | --- |\n| Champion | ValkyrieRush | 74% |\n| Runner-Up | SunfireRa | 69% |\n| 3rd Place | FrostArchers | 64% |',
      },
    },
  },
];

const LOCALE_TO_VIDEO_LANGUAGE: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  ta: 'Tamil',
  hi: 'Hindi',
  ar: 'Arabic',
};

function resolvePreferredVideoLanguage(localeParam?: string | null): string {
  const base = (localeParam ?? 'en').toLowerCase().split(/[-_]/)[0] ?? 'en';
  return LOCALE_TO_VIDEO_LANGUAGE[base] ?? 'English';
}

function prioritizeVideosByLanguage(videos: CreatorVideo[], preferredLanguage: string): CreatorVideo[] {
  const target = preferredLanguage.toLowerCase();
  const rank = (videoLanguage: string): number => {
    const normalized = videoLanguage.toLowerCase();
    if (normalized === target) return 0;
    if (normalized === 'english') return 1;
    return 2;
  };
  return videos
    .map((video, index) => ({ video, index, score: rank(video.language) }))
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map((entry) => entry.video);
}

const CREATORS_SEED: CreatorVideo[] = [
  {
    id: '44444444-4444-4444-8444-444444444401',
    title: 'The Ultimate Mini Myths Guide',
    creatorName: 'Mythic Forge',
    creatorChannelUrl: 'https://www.youtube.com/@MiniMythsOfficial',
    videoUrl: 'https://www.youtube.com/@MiniMythsOfficial/videos',
    thumbnailUrl: '/assets/creator_featured_guide.png',
    thumbnailWebpUrl: '/assets/creator_featured_guide.webp',
    durationSeconds: 860,
    durationFormatted: '14:20',
    language: 'English',
    category: 'Guides',
    gameVersion: '1.0',
    publishedAt: new Date(Date.now() - 86_400_000).toISOString(),
    isFeatured: true,
  },
  {
    id: '44444444-4444-4444-8444-444444444407',
    title: 'Bridge Ambush & Synergy Secrets',
    creatorName: 'Athena Tactix',
    creatorChannelUrl: 'https://www.youtube.com/@MiniMythsOfficial',
    videoUrl: 'https://www.youtube.com/@MiniMythsOfficial/videos',
    thumbnailUrl: '/assets/creator_deck_strategy.png',
    thumbnailWebpUrl: '/assets/creator_deck_strategy.webp',
    durationSeconds: 612,
    durationFormatted: '10:12',
    language: 'English',
    category: 'Guides',
    gameVersion: '1.0',
    publishedAt: new Date(Date.now() - 36 * 3_600_000).toISOString(),
    isFeatured: true,
  },
  {
    id: '44444444-4444-4444-8444-444444444402',
    title: 'Best Beginner Decks',
    creatorName: 'AstraPlays',
    creatorChannelUrl: 'https://www.youtube.com/@MiniMythsOfficial',
    videoUrl: 'https://www.youtube.com/@MiniMythsOfficial/videos',
    thumbnailUrl: '/assets/creator_beginner_decks.png',
    thumbnailWebpUrl: '/assets/creator_beginner_decks.webp',
    durationSeconds: 760,
    durationFormatted: '12:40',
    language: 'English',
    category: 'Guides',
    gameVersion: '1.0',
    publishedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    isFeatured: false,
  },
  {
    id: '44444444-4444-4444-8444-444444444403',
    title: 'Road to the Top League',
    creatorName: 'Kaveri Arena',
    creatorChannelUrl: 'https://www.youtube.com/@MiniMythsOfficial',
    videoUrl: 'https://www.youtube.com/@MiniMythsOfficial/streams',
    thumbnailUrl: '/assets/creator_top_league.png',
    thumbnailWebpUrl: '/assets/creator_top_league.webp',
    durationSeconds: 585,
    durationFormatted: '09:45',
    language: 'Tamil',
    category: 'Gameplay',
    gameVersion: '1.0',
    publishedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    isFeatured: false,
  },
  {
    id: '44444444-4444-4444-8444-444444444404',
    title: 'Insane Comebacks',
    creatorName: 'Surya Tactix',
    creatorChannelUrl: 'https://www.youtube.com/@MiniMythsOfficial',
    videoUrl: 'https://www.youtube.com/@MiniMythsOfficial/shorts',
    thumbnailUrl: '/assets/creator_comebacks.png',
    thumbnailWebpUrl: '/assets/creator_comebacks.webp',
    durationSeconds: 310,
    durationFormatted: '05:10',
    language: 'Hindi',
    category: 'Highlights',
    gameVersion: '1.0',
    publishedAt: new Date(Date.now() - 4 * 86_400_000).toISOString(),
    isFeatured: false,
  },
  {
    id: '44444444-4444-4444-8444-444444444405',
    title: 'Master Your Champions',
    creatorName: 'Valhalla Vault',
    creatorChannelUrl: 'https://www.youtube.com/@MiniMythsOfficial',
    videoUrl: 'https://www.youtube.com/@MiniMythsOfficial/playlists',
    thumbnailUrl: '/assets/creator_champions.png',
    thumbnailWebpUrl: '/assets/creator_champions.webp',
    durationSeconds: 500,
    durationFormatted: '08:20',
    language: 'English',
    category: 'Guides',
    gameVersion: '1.0',
    publishedAt: new Date(Date.now() - 5 * 86_400_000).toISOString(),
    isFeatured: false,
  },
  {
    id: '44444444-4444-4444-8444-444444444406',
    title: 'Estrategias de Panteón',
    creatorName: 'MitoLatino',
    creatorChannelUrl: 'https://www.youtube.com/@MiniMythsOfficial',
    videoUrl: 'https://www.youtube.com/@MiniMythsOfficial/videos',
    thumbnailUrl: '/assets/creator_beginner_decks.png',
    thumbnailWebpUrl: '/assets/creator_beginner_decks.webp',
    durationSeconds: 615,
    durationFormatted: '10:15',
    language: 'Spanish',
    category: 'Gameplay',
    gameVersion: '1.0',
    publishedAt: new Date(Date.now() - 6 * 86_400_000).toISOString(),
    isFeatured: false,
  },
];

function buildEventView(state: MockPersistedState): {
  event: NonNullable<SeasonalEventResponse['event']>;
  contribution: PlayerContributionResponse;
} {
  const now = Date.now();
  const isGrace = state.scenario === 'grace_period';
  const isReadyBox = state.scenario === 'ready_box';
  const isIneligible = state.scenario === 'ineligible';

  const globalProgress = isReadyBox ? 52400 : isGrace ? 51800 : 38420;
  const contributionCount = isIneligible ? 2 : 24;
  const minimumRequired = 5;
  const isEligible = contributionCount >= minimumRequired;

  const statusFor = (
    id: string,
    targetCount: number
  ): NonNullable<SeasonalEventResponse['event']>['milestones'][number]['status'] => {
    if (state.claimedMilestones.includes(id)) return 'claimed';
    if (isGrace && id === 's1_moondust_100') return 'expired';
    if (globalProgress < targetCount) return 'locked_progress';
    if (!isEligible) return 'locked_ineligible';
    return 'claimable';
  };

  const event: NonNullable<SeasonalEventResponse['event']> = {
    id: '55555555-5555-4555-8555-555555555501',
    seasonCode: 'S1',
    seasonName: 'Season 1',
    title: 'UNITED PANTHEONS',
    description: 'Complete 50,000 duels together!',
    objectiveLabel: 'Verified Duels',
    bannerUrl: '/assets/banner_united_pantheons.png',
    startsAt: new Date(now - (isGrace ? 29 : 7) * 86_400_000).toISOString(),
    endsAt: new Date(now + (isGrace ? -1 : 21) * 86_400_000).toISOString(),
    claimGraceEndsAt: new Date(now + (isGrace ? 3 : 25) * 86_400_000).toISOString(),
    serverNow: new Date(now).toISOString(),
    status: isGrace ? 'grace_period' : 'active',
    globalProgress,
    targetCount: 50000,
    minimumContribution: minimumRequired,
    hasBonusMilestones: true,
    milestones: [
      {
        id: 's1_gold_500',
        title: '500 Gold',
        rewardType: 'gold',
        rewardAmount: 500,
        iconUrl: '/assets/reward_gold.png',
        targetCount: 15000,
        isBonus: false,
        status: statusFor('s1_gold_500', 15000),
        claimedAt: state.claimedMilestones.includes('s1_gold_500') ? new Date(now).toISOString() : null,
        receiptId: state.claimedMilestones.includes('s1_gold_500') ? 'RCP-MOCK-GOLD' : null,
      },
      {
        id: 's1_moondust_100',
        title: '100 Moondust',
        rewardType: 'moondust',
        rewardAmount: 100,
        iconUrl: '/assets/reward_moondust.png',
        targetCount: 30000,
        isBonus: false,
        status: statusFor('s1_moondust_100', 30000),
        claimedAt: state.claimedMilestones.includes('s1_moondust_100') ? new Date(now).toISOString() : null,
        receiptId: state.claimedMilestones.includes('s1_moondust_100') ? 'RCP-MOCK-DUST' : null,
      },
      {
        id: 's1_myth_box',
        title: 'Olympus Myth Box',
        rewardType: 'myth_box',
        rewardAmount: 1,
        iconUrl: '/assets/box_olympus.png',
        targetCount: 50000,
        isBonus: false,
        status: statusFor('s1_myth_box', 50000),
        claimedAt: state.claimedMilestones.includes('s1_myth_box') ? new Date(now).toISOString() : null,
        receiptId: state.claimedMilestones.includes('s1_myth_box') ? 'RCP-MOCK-BOX' : null,
      },
      {
        id: 's1_bonus_box',
        title: 'Bonus Myth Box',
        rewardType: 'myth_box',
        rewardAmount: 1,
        iconUrl: '/assets/box_olympus.png',
        targetCount: 65000,
        isBonus: true,
        status: statusFor('s1_bonus_box', 65000),
        claimedAt: state.claimedMilestones.includes('s1_bonus_box') ? new Date(now).toISOString() : null,
        receiptId: state.claimedMilestones.includes('s1_bonus_box') ? 'RCP-MOCK-BONUS' : null,
      },
    ],
  };

  const contribution: PlayerContributionResponse = {
    eventId: event.id,
    contributionCount,
    minimumRequired,
    isEligible,
    remainingToEligibility: Math.max(0, minimumRequired - contributionCount),
    lastVerifiedMatchAt: new Date(now - 3600_000).toISOString(),
  };

  return { event, contribution };
}

function computeNotifications(state: MockPersistedState): NotificationSummary {
  const unreadAnnouncementIds = ANNOUNCEMENT_SEED.map((a) => a.id).filter(
    (id) => !state.readAnnouncements.includes(id)
  );
  const needsDailyVote = state.dailyVote === null;
  const hasUnvotedPoll = state.pollVoteOptionId === null;
  const newsUnread = unreadAnnouncementIds.length + (needsDailyVote ? 1 : 0) + (hasUnvotedPoll ? 1 : 0);

  const feedIds = CREATORS_SEED.filter(
    (v) => !v.isFeatured && !state.readCreatorVideos.includes(v.id)
  ).map((v) => v.id);
  const { event } = buildEventView(state);
  const claimableMilestoneIds = event.milestones
    .filter((m) => m.status === 'claimable')
    .map((m) => m.id);
  const eventsUnread = claimableMilestoneIds.length;

  return {
    totalUnread: newsUnread + feedIds.length + eventsUnread,
    hasActionRequired: needsDailyVote || claimableMilestoneIds.length > 0,
    tabs: {
      news: {
        unreadCount: newsUnread,
        hasActionRequired: needsDailyVote || hasUnvotedPoll,
        unreadAnnouncementIds,
        needsDailyVote,
        hasUnvotedPoll,
      },
      creators: {
        unreadCount: feedIds.length,
        newVideoIds: feedIds,
      },
      events: {
        unreadCount: eventsUnread,
        claimableMilestoneIds,
        hasLiveWeeklyEvent: true,
      },
    },
  };
}

function buildAnnouncements(state: MockPersistedState, localeParam: string): AnnouncementDetail[] {
  const loc = (['en', 'es', 'ta', 'hi', 'ar'].includes(localeParam) ? localeParam : 'en') as SupportedLocale;
  return ANNOUNCEMENT_SEED.map((a) => {
    const tr = a.translations[loc as keyof typeof a.translations] ?? a.translations.en;
    return {
      id: a.id,
      slug: a.slug,
      category: a.category,
      title: tr.title,
      summary: tr.summary,
      bodyMarkdown: tr.bodyMarkdown,
      heroImageUrl: a.heroImageUrl,
      heroWebpUrl: a.heroWebpUrl,
      heroAvifUrl: a.heroAvifUrl,
      heroAccent: a.heroAccent,
      pinned: a.pinned,
      priority: a.priority,
      publishedAt: new Date(Date.now() - a.daysAgo * 86_400_000).toISOString(),
      expiresAt: null,
      locale: loc,
      isRead: state.readAnnouncements.includes(a.id),
      authorDisplay: 'Mini Myths Team',
      tags: a.tags,
    };
  });
}

function buildActivePoll(state: MockPersistedState): ActivePollResponse {
  const now = Date.now();
  const baseCounts: Record<string, number> = {
    opt_greek: 1420,
    opt_norse: 1180,
    opt_hindu: 960,
    opt_egyptian: 640,
  };
  if (state.pollVoteOptionId && baseCounts[state.pollVoteOptionId] !== undefined) {
    baseCounts[state.pollVoteOptionId] = baseCounts[state.pollVoteOptionId]! + 1;
  }
  const hasVoted = state.pollVoteOptionId !== null;
  const totalVotes = Object.values(baseCounts).reduce((a, b) => a + b, 0);

  const isAr =
    state.locale === 'ar' ||
    (typeof document !== 'undefined' && document.documentElement.lang === 'ar');
  const rawOptions = [
    { id: 'opt_greek', label: isAr ? 'اليونانية' : 'Greek' },
    { id: 'opt_norse', label: isAr ? 'النوردية' : 'Norse' },
    { id: 'opt_hindu', label: isAr ? 'الهندوسية' : 'Hindu' },
    { id: 'opt_egyptian', label: isAr ? 'المصرية' : 'Egyptian' },
  ];

  const roundedPcts = (() => {
    if (!hasVoted || totalVotes <= 0) return null;
    const exact = rawOptions.map((o) => {
      const c = baseCounts[o.id] ?? 0;
      const pct = (c / totalVotes) * 100;
      return { id: o.id, floor: Math.floor(pct), rem: pct - Math.floor(pct) };
    });
    let remaining = 100 - exact.reduce((acc, item) => acc + item.floor, 0);
    const byRem = [...exact].sort((a, b) => b.rem - a.rem);
    const bonus = new Set<string>();
    for (const item of byRem) {
      if (remaining <= 0) break;
      bonus.add(item.id);
      remaining -= 1;
    }
    return new Map(exact.map((e) => [e.id, e.floor + (bonus.has(e.id) ? 1 : 0)]));
  })();

  return {
    poll: {
      id: '33333333-3333-4333-8333-333333333301',
      question: isAr
        ? 'أي ميثولوجيا يجب أن نستكشفها تالياً؟'
        : 'Which mythology should we explore next?',
      description: isAr
        ? 'ساعد في توجيه سمات المواسم القادمة ومفاهيم الأساطير.'
        : 'Help guide upcoming season theming and Myth concepts.',
      closesAt: new Date(now + 12 * 86_400_000).toISOString(),
      secondsRemaining: 12 * 86400,
      hasVoted,
      selectedOptionId: state.pollVoteOptionId,
      ...(hasVoted ? { totalVotes } : {}),
      options: rawOptions.map((o) => {
        if (!hasVoted) return o;
        const count = baseCounts[o.id] ?? 0;
        return {
          ...o,
          voteCount: count,
          percentage: roundedPcts?.get(o.id) ?? 0,
        };
      }),
    },
  };
}

function buildBalanceStatus(state: MockPersistedState): BalanceVoteStatus {
  const now = new Date();
  const voteDateUtc = now.toISOString().slice(0, 10);
  const tomorrowUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const secondsRemaining = Math.max(60, Math.floor((tomorrowUtc.getTime() - now.getTime()) / 1000));
  return {
    voteDateUtc,
    resetsAtUtc: tomorrowUtc.toISOString(),
    secondsRemaining,
    hasVotedToday: state.dailyVote !== null,
    todayVote: state.dailyVote,
  };
}

function pastMonthLabelAndKey(monthsAgo: number): { key: string; label: string } {
  const d = new Date();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - monthsAgo, 1));
  const key = target.toISOString().slice(0, 7);
  const label = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    target
  );
  return { key, label };
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errResponse(status: number, code: string, message: string): Response {
  return jsonResponse(
    { code, message, correlationId: `mock-${Date.now()}`, retryable: status >= 500 },
    status
  );
}

let installed = false;

export function installStandaloneMockFetch(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const baseOrigin =
      window.location.origin && window.location.origin !== 'null'
        ? window.location.origin
        : 'http://minimyths.local';
    const parsed = new URL(rawUrl, baseOrigin);

    if (!parsed.pathname.startsWith('/api/v1/')) {
      return originalFetch(input, init);
    }

    const endpoint = parsed.pathname.replace(/^\/api/, '');
    const method = (init?.method ?? 'GET').toUpperCase();
    const state = loadState();
    let reqBody: Record<string, unknown> = {};
    if (typeof init?.body === 'string' && init.body.trim()) {
      try {
        reqBody = JSON.parse(init.body) as Record<string, unknown>;
      } catch {
        reqBody = {};
      }
    }

    if (endpoint === '/v1/dev/issue-grant' && method === 'POST') {
      return jsonResponse({ grant: 'mock-native-grant-standalone-preview' });
    }

    if (endpoint === '/v1/session/exchange' && method === 'POST') {
      const requestedLoc = reqBody.locale as SupportedLocale | undefined;
      const effectiveLoc =
        requestedLoc && ['en', 'es', 'ta', 'hi', 'ar'].includes(requestedLoc)
          ? requestedLoc
          : state.locale;
      if (isStandaloneDebugMode() && effectiveLoc !== state.locale) {
        state.locale = effectiveLoc;
        saveState(state);
      }
      return jsonResponse({
        csrfToken: 'mock-csrf-token-standalone',
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        player: {
          playerTag: '#MYTH01',
          displayName: 'DemoHero',
          avatarCharacterId: 'hercules',
          arenaLeague: 'Pantheon Challenger',
          preferences: {
            locale: effectiveLoc,
            sfxEnabled: true,
            musicEnabled: true,
            reducedMotion: false,
            safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
          },
        },
      });
    }

    if (endpoint === '/v1/bootstrap' && method === 'GET') {
      const reqLocale = (parsed.searchParams.get('locale') as SupportedLocale | null) ?? state.locale;
      const body: BootstrapResponse = {
        serverTimeUtc: new Date().toISOString(),
        authenticated: true,
        player: {
          playerTag: '#MYTH01',
          displayName: 'DemoHero',
          avatarCharacterId: 'hercules',
          arenaLeague: 'Pantheon Challenger',
          preferences: {
            locale: reqLocale,
            sfxEnabled: true,
            musicEnabled: true,
            reducedMotion: false,
            safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
          },
        },
        csrfToken: 'mock-csrf-token-standalone',
        sessionExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
        featureFlags: {
          balanceVotingEnabled: true,
          pollsEnabled: true,
          creatorsEnabled: true,
          seasonalEventEnabled: true,
          redeemCodesEnabled: true,
          bugReportsEnabled: true,
        },
        links: {
          discordUrl: 'https://discord.gg/minimyths',
          youtubeUrl: 'https://www.youtube.com/@MiniMythsOfficial',
          redditUrl: 'https://www.reddit.com/r/MiniMyths',
          becomeCreatorUrl: 'https://creators.minimyths.example.com/apply',
        },
        notifications: computeNotifications(state),
      };
      return jsonResponse(body);
    }

    if (endpoint === '/v1/news' && method === 'GET') {
      if (state.scenario === 'offline_error') {
        return errResponse(503, 'SERVICE_UNAVAILABLE', 'Simulated network outage for preview error recovery inspection.');
      }
      const loc = parsed.searchParams.get('locale') ?? state.locale;
      const items = buildAnnouncements(state, loc);
      const summaryItems: AnnouncementSummary[] = items.map(
        ({ bodyMarkdown: _b, authorDisplay: _a, tags: _t, ...rest }) => rest
      );
      const res: NewsListResponse = {
        carousel: summaryItems.slice(0, 3),
        items: summaryItems,
        nextCursor: null,
        total: summaryItems.length,
      };
      return jsonResponse(res);
    }

    if (endpoint.startsWith('/v1/news/') && method === 'GET') {
      const id = decodeURIComponent(endpoint.replace('/v1/news/', ''));
      const loc = parsed.searchParams.get('locale') ?? state.locale;
      const found = buildAnnouncements(state, loc).find((a) => a.id === id);
      if (!found) return errResponse(404, 'NOT_FOUND', 'Announcement not found');
      return jsonResponse(found);
    }

    if (endpoint === '/v1/roster' && method === 'GET') {
      const res: RosterResponse = { characters: ROSTER };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/balance-votes/today' && method === 'GET') {
      return jsonResponse(buildBalanceStatus(state));
    }

    if (endpoint === '/v1/balance-votes' && method === 'POST') {
      if (state.dailyVote) {
        return errResponse(409, 'ALREADY_VOTED_TODAY', 'Daily balance vote already submitted for today.');
      }
      const buffCharacterId = String(reqBody.buffCharacterId ?? '');
      const nerfCharacterId = String(reqBody.nerfCharacterId ?? '');
      if (!buffCharacterId || !nerfCharacterId || buffCharacterId === nerfCharacterId) {
        return errResponse(400, 'INVALID_VOTE', 'Buff and Nerf selections must be distinct valid characters.');
      }
      state.dailyVote = { buffCharacterId, nerfCharacterId };
      saveState(state);
      return jsonResponse(buildBalanceStatus(state));
    }

    if (endpoint === '/v1/balance-reports' && method === 'GET') {
      const m1 = pastMonthLabelAndKey(1);
      const m2 = pastMonthLabelAndKey(2);
      const res: BalanceReportsResponse = {
        reports: [
          {
            id: '22222222-2222-4222-8222-222222222201',
            monthKey: m1.key,
            monthLabel: m1.label,
            publishedAt: new Date(Date.now() - 10 * 86_400_000).toISOString(),
            participationTier: 'High Participation',
            topBuffs: [
              { characterId: 'hercules', characterName: 'Hercules', role: 'Myth', portraitUrl: '/assets/char_hercules.webp', sharePercent: 28 },
              { characterId: 'agni', characterName: 'Agni', role: 'Myth', portraitUrl: '/assets/char_agni.webp', sharePercent: 21 },
              { characterId: 'skadi', characterName: 'Skadi', role: 'Myth', portraitUrl: '/assets/char_skadi.webp', sharePercent: 15 },
            ],
            topNerfs: [
              { characterId: 'loki', characterName: 'Loki', role: 'Myth', portraitUrl: '/assets/char_loki.webp', sharePercent: 31 },
              { characterId: 'artemis', characterName: 'Artemis', role: 'Champion', portraitUrl: '/assets/char_artemis.webp', sharePercent: 22 },
              { characterId: 'surtr', characterName: 'Surtr', role: 'Myth', portraitUrl: '/assets/char_surtr.webp', sharePercent: 14 },
            ],
            developerSummary:
              'Players highlighted Loki shadow burst pressure in higher leagues while requesting early-round durability for Hercules.',
          },
          {
            id: '22222222-2222-4222-8222-222222222202',
            monthKey: m2.key,
            monthLabel: m2.label,
            publishedAt: new Date(Date.now() - 40 * 86_400_000).toISOString(),
            participationTier: 'Standard Participation',
            topBuffs: [
              { characterId: 'ra', characterName: 'Ra', role: 'Myth', portraitUrl: '/assets/char_ra.webp', sharePercent: 26 },
              { characterId: 'murugan', characterName: 'Murugan', role: 'Champion', portraitUrl: '/assets/char_murugan.webp', sharePercent: 19 },
              { characterId: 'hel', characterName: 'Hel', role: 'Myth', portraitUrl: '/assets/char_hel.webp', sharePercent: 14 },
            ],
            topNerfs: [
              { characterId: 'loki', characterName: 'Loki', role: 'Myth', portraitUrl: '/assets/char_loki.webp', sharePercent: 29 },
              { characterId: 'surtr', characterName: 'Surtr', role: 'Myth', portraitUrl: '/assets/char_surtr.webp', sharePercent: 20 },
              { characterId: 'ares', characterName: 'Ares', role: 'Champion', portraitUrl: '/assets/char_ares.webp', sharePercent: 13 },
            ],
            developerSummary: 'Baseline launch telemetry review across Myth and Champion pairings.',
          },
        ],
      };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/polls/active' && method === 'GET') {
      return jsonResponse(buildActivePoll(state));
    }

    if (endpoint.startsWith('/v1/polls/') && endpoint.endsWith('/vote') && method === 'POST') {
      if (state.pollVoteOptionId) {
        return errResponse(409, 'POLL_ALREADY_VOTED', 'You have already voted in this poll.');
      }
      state.pollVoteOptionId = String(reqBody.optionId ?? 'opt_greek');
      saveState(state);
      return jsonResponse(buildActivePoll(state));
    }

    if (endpoint === '/v1/polls/archive' && method === 'GET') {
      const res: PollArchiveResponse = {
        polls: [
          {
            id: '33333333-3333-4333-8333-333333333302',
            question: 'Favorite weekend duel modifier?',
            closedAt: new Date(Date.now() - 15 * 86_400_000).toISOString(),
            totalVotes: 9840,
            options: [
              { id: 'opt_arch_1', label: 'Double Elixir', voteCount: 4428, percentage: 45 },
              { id: 'opt_arch_2', label: 'Random Champion Draft', voteCount: 3444, percentage: 35 },
              { id: 'opt_arch_3', label: 'Sudden Death Arena', voteCount: 1968, percentage: 20 },
            ],
          },
        ],
      };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/creators/featured' && method === 'GET') {
      const localeParam = parsed.searchParams.get('locale') ?? state.locale;
      const preferredLanguage = resolvePreferredVideoLanguage(localeParam);
      const featuredCandidates = prioritizeVideosByLanguage(
        CREATORS_SEED.filter((c) => c.isFeatured),
        preferredLanguage
      );
      return jsonResponse({
        featured: featuredCandidates[0] ?? null,
        featuredList: featuredCandidates,
      });
    }

    if (endpoint === '/v1/creators/videos' && method === 'GET') {
      if (state.scenario === 'offline_error') {
        return errResponse(503, 'SERVICE_UNAVAILABLE', 'Simulated network outage for preview error recovery inspection.');
      }
      const localeParam = parsed.searchParams.get('locale') ?? state.locale;
      const preferredLanguage = resolvePreferredVideoLanguage(localeParam);
      const legacyLanguage = parsed.searchParams.get('language');
      const category = (parsed.searchParams.get('category') ?? 'All') as CreatorCategory;
      const limit = Number(parsed.searchParams.get('limit') ?? '3');
      const offset = Number(parsed.searchParams.get('cursor') ?? '0') || 0;
      const feed = CREATORS_SEED.filter((v) => !v.isFeatured);
      const filteredByCategory = feed.filter(
        (v) =>
          (category === 'All' || v.category === category) &&
          (!legacyLanguage || legacyLanguage === 'All' || v.language === legacyLanguage)
      );
      const matching = prioritizeVideosByLanguage(filteredByCategory, preferredLanguage);
      const items = matching.slice(offset, offset + limit);
      const nextOffset = offset + limit;
      const availableLanguages = ['All', ...Array.from(new Set(feed.map((v) => v.language)))];
      const res: CreatorVideosResponse = {
        items,
        nextCursor: matching.length > nextOffset ? String(nextOffset) : null,
        totalMatching: matching.length,
        availableLanguages,
      };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/events/community' && method === 'GET') {
      if (state.scenario === 'offline_error') {
        return errResponse(503, 'SERVICE_UNAVAILABLE', 'Simulated network outage for preview error recovery inspection.');
      }
      const { event } = buildEventView(state);
      const res: SeasonalEventResponse = { event };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/events/contribution' && method === 'GET') {
      const { contribution } = buildEventView(state);
      return jsonResponse(contribution);
    }

    if (endpoint.startsWith('/v1/milestones/') && endpoint.endsWith('/claim') && method === 'POST') {
      const milestoneId = decodeURIComponent(endpoint.replace('/v1/milestones/', '').replace('/claim', ''));
      const { event } = buildEventView(state);
      const target = event.milestones.find((m) => m.id === milestoneId);
      if (!target) {
        return errResponse(404, 'MILESTONE_NOT_FOUND', 'Milestone not found.');
      }
      if (target.status === 'expired') {
        return errResponse(410, 'CLAIM_EXPIRED', 'Claim grace window expired for this milestone.');
      }
      if (target.status === 'locked_ineligible') {
        return errResponse(403, 'NOT_ELIGIBLE', 'Play 5 verified duels to qualify for seasonal rewards.');
      }
      if (target.status === 'locked_progress') {
        return errResponse(400, 'MILESTONE_LOCKED', 'Milestone target not yet reached.');
      }
      if (!state.claimedMilestones.includes(milestoneId)) {
        state.claimedMilestones.push(milestoneId);
        saveState(state);
      }
      const isBonus = milestoneId === 's1_bonus_box';
      const boxItems =
        target.rewardType === 'myth_box'
          ? isBonus
            ? [
                { kind: 'moondust' as const, label: '200 Moondust', amount: 200, iconUrl: '/assets/reward_moondust.png', accentColor: '#8ec7ff' },
                { kind: 'emblem' as const, label: 'Immortal Crest', amount: 1, iconUrl: '/assets/reward_emblem.png', accentColor: '#ffd447' },
                { kind: 'sundust' as const, label: '15 Sundust', amount: 15, iconUrl: '/assets/reward_sundust.png', accentColor: '#ffb74d' },
              ]
            : [
                { kind: 'moondust' as const, label: '150 Moondust', amount: 150, iconUrl: '/assets/reward_moondust.png', accentColor: '#8ec7ff' },
                { kind: 'pieces' as const, label: 'Hercules Pieces', amount: 10, iconUrl: '/assets/char_hercules.png', characterId: 'hercules', accentColor: '#f2aa24' },
                { kind: 'sundust' as const, label: '5 Sundust', amount: 5, iconUrl: '/assets/reward_sundust.png', accentColor: '#ffd447' },
              ]
          : undefined;
      const res: ClaimMilestoneResponse = {
        milestoneId,
        status: 'claimed',
        receiptId: `RCP-${Date.now().toString().slice(-6)}`,
        rewardType: target.rewardType,
        rewardAmount: target.rewardAmount,
        rewardLabel: target.title,
        claimedAt: new Date().toISOString(),
        ...(target.rewardType === 'myth_box'
          ? { boxTier: isBonus ? 'crystal' : 'olympus', rewardItems: boxItems }
          : {}),
      };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/events/calendar' && method === 'GET') {
      const now = Date.now();
      const res: WeeklyCalendarResponse = {
        seasonName: 'Season 1',
        serverNow: new Date(now).toISOString(),
        weeks: [
          {
            id: '66666666-6666-4666-8666-666666666601',
            weekNumber: 1,
            title: 'Crown Collection',
            description: 'Collect crowns across ranked and casual duels to climb weekly tiers on Home.',
            iconKey: 'crown',
            iconUrl: '/assets/icon_crown.png',
            startsAt: new Date(now - 10 * 86_400_000).toISOString(),
            endsAt: new Date(now - 3 * 86_400_000).toISOString(),
            status: 'past',
            countdownSeconds: null,
            homeDeepLinkPayload: { weeklyEventId: '66666666-6666-4666-8666-666666666601', screen: 'weekly_crown_collection' },
          },
          {
            id: '66666666-6666-4666-8666-666666666602',
            weekNumber: 2,
            title: 'Victory Hunt',
            description: 'Win eligible arena duels during Victory Hunt to progress your personal track on Home.',
            iconKey: 'trophy',
            iconUrl: '/assets/icon_trophy.png',
            startsAt: new Date(now - 3 * 86_400_000).toISOString(),
            endsAt: new Date(now + 4 * 86_400_000).toISOString(),
            status: 'live',
            countdownSeconds: 4 * 86400,
            homeDeepLinkPayload: { weeklyEventId: '66666666-6666-4666-8666-666666666602', screen: 'weekly_victory_hunt' },
          },
          {
            id: '66666666-6666-4666-8666-666666666603',
            weekNumber: 3,
            title: 'Battle Marathon',
            description: 'Deploy diverse Myth synergies across consecutive matches in Week 3.',
            iconKey: 'swords',
            iconUrl: '/assets/icon_swords.png',
            startsAt: new Date(now + 4 * 86_400_000).toISOString(),
            endsAt: new Date(now + 11 * 86_400_000).toISOString(),
            status: 'upcoming',
            countdownSeconds: 4 * 86400,
            homeDeepLinkPayload: { weeklyEventId: '66666666-6666-4666-8666-666666666603', screen: 'weekly_battle_marathon' },
          },
          {
            id: '66666666-6666-4666-8666-666666666604',
            weekNumber: 4,
            title: "Champion's Trial",
            description: 'Put your flagship Champions to the test in the Season 1 finale.',
            iconKey: 'flame',
            iconUrl: '/assets/icon_blessing.png',
            startsAt: new Date(now + 11 * 86_400_000).toISOString(),
            endsAt: new Date(now + 18 * 86_400_000).toISOString(),
            status: 'upcoming',
            countdownSeconds: 11 * 86400,
            homeDeepLinkPayload: { weeklyEventId: '66666666-6666-4666-8666-666666666604', screen: 'weekly_champions_trial' },
          },
        ],
      };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/redeem' && method === 'POST') {
      const code = String(reqBody.code ?? '').trim().toUpperCase();
      if (!['MYTHS2026', 'OLYMPUSBOX', 'ROYALBOX', 'GIFTBOX'].includes(code)) {
        return errResponse(404, 'CODE_INVALID', 'Invalid or expired code. Try MYTHS2026 or OLYMPUSBOX!');
      }
      if (state.redeemedCodes.includes(code)) {
        return errResponse(409, 'CODE_ALREADY_REDEEMED', `You have already redeemed ${code}.`);
      }
      state.redeemedCodes.push(code);
      saveState(state);
      const rId = `RDM-${Date.now().toString().slice(-6)}`;
      const res: RedeemCodeResponse =
        code === 'OLYMPUSBOX'
          ? {
              success: true,
              rewardLabel: '1x Olympus Box',
              rewardType: 'myth_box',
              rewardAmount: 1,
              receiptId: rId,
              boxTier: 'olympus',
              rewardItems: [
                { kind: 'moondust', label: '150 Moondust', amount: 150, iconUrl: '/assets/reward_moondust.png', accentColor: '#8ec7ff' },
                { kind: 'pieces', label: 'Athena Pieces', amount: 4, iconUrl: '/assets/char_athena.png', characterId: 'athena', accentColor: '#4287f5' },
                { kind: 'sundust', label: '5 Sundust', amount: 5, iconUrl: '/assets/reward_sundust.png', accentColor: '#ffd447' },
              ],
            }
          : code === 'ROYALBOX'
            ? {
                success: true,
                rewardLabel: '1x Royal Box',
                rewardType: 'myth_box',
                rewardAmount: 1,
                receiptId: rId,
                boxTier: 'royal',
                rewardItems: [
                  { kind: 'moondust', label: '60 Moondust', amount: 60, iconUrl: '/assets/reward_moondust.png', accentColor: '#8ec7ff' },
                  { kind: 'pieces', label: 'Murugan Pieces', amount: 3, iconUrl: '/assets/char_murugan.png', characterId: 'murugan', accentColor: '#24b47e' },
                ],
              }
            : code === 'GIFTBOX'
              ? {
                  success: true,
                  rewardLabel: '1x Gift Box',
                  rewardType: 'myth_box',
                  rewardAmount: 1,
                  receiptId: rId,
                  boxTier: 'gift',
                  rewardItems: [
                    { kind: 'stardust', label: '25 Stardust', amount: 25, iconUrl: '/assets/reward_stardust.png', accentColor: '#f29eff' },
                  ],
                }
              : {
                  success: true,
                  rewardLabel: '250 Gold',
                  rewardType: 'gold',
                  rewardAmount: 250,
                  receiptId: rId,
                  rewardItems: [
                    { kind: 'gold', label: '250 Gold', amount: 250, iconUrl: '/assets/reward_gold.png', accentColor: '#ffd447' },
                  ],
                };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/feedback' && method === 'POST') {
      const res: FeedbackResponse = {
        referenceCode: `MM-${Math.floor(100000 + Math.random() * 899999)}`,
        status: 'received',
        createdAt: new Date().toISOString(),
      };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/notifications' && method === 'GET') {
      return jsonResponse(computeNotifications(state));
    }

    if (endpoint === '/v1/notifications/read' && method === 'POST') {
      if (reqBody.targetType === 'announcement' && typeof reqBody.targetId === 'string') {
        if (!state.readAnnouncements.includes(reqBody.targetId)) {
          state.readAnnouncements.push(reqBody.targetId);
          saveState(state);
        }
      } else if (reqBody.targetType === 'creator_video' && typeof reqBody.targetId === 'string') {
        if (!state.readCreatorVideos.includes(reqBody.targetId)) {
          state.readCreatorVideos.push(reqBody.targetId);
          saveState(state);
        }
      }
      return jsonResponse(computeNotifications(state));
    }

    if (endpoint === '/v1/analytics/events' && method === 'POST') {
      return jsonResponse({ ok: true });
    }

    return errResponse(404, 'MOCK_NOT_FOUND', `Unhandled mock route: ${endpoint}`);
  };
}
