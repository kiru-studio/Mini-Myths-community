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

const STORAGE_KEY = 'mm_standalone_mock_state_v1';

interface MockPersistedState {
  locale: SupportedLocale;
  readAnnouncements: string[];
  dailyVote: { buffCharacterId: string; nerfCharacterId: string } | null;
  pollVoteOptionId: string | null;
  claimedMilestones: string[];
  redeemedCodes: string[];
}

function defaultState(): MockPersistedState {
  return {
    locale: 'en',
    readAnnouncements: [],
    dailyVote: null,
    pollVoteOptionId: null,
    claimedMilestones: [],
    redeemedCodes: [],
  };
}

function loadState(): MockPersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...(JSON.parse(raw) as Partial<MockPersistedState>) };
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

const ROSTER: Character[] = [
  { id: 'hercules', slug: 'hercules', name: 'Hercules', role: 'Myth', mythology: 'Greek', portraitUrl: '/assets/char_hercules.png', portraitWebpUrl: '/assets/char_hercules.webp', portraitAvifUrl: '/assets/char_hercules.avif', accentColor: '#f2aa24', tagline: 'Unstoppable Lion Champion' },
  { id: 'agni', slug: 'agni', name: 'Agni', role: 'Myth', mythology: 'Hindu', portraitUrl: '/assets/char_agni.png', portraitWebpUrl: '/assets/char_agni.webp', portraitAvifUrl: '/assets/char_agni.avif', accentColor: '#e85527', tagline: 'Lord of Sacred Flame' },
  { id: 'skadi', slug: 'skadi', name: 'Skadi', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_skadi.png', portraitWebpUrl: '/assets/char_skadi.webp', portraitAvifUrl: '/assets/char_skadi.avif', accentColor: '#45b6f7', tagline: 'Huntress of Winter Peaks' },
  { id: 'surtr', slug: 'surtr', name: 'Surtr', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_surtr.png', portraitWebpUrl: '/assets/char_surtr.webp', portraitAvifUrl: '/assets/char_surtr.avif', accentColor: '#d94c1a', tagline: 'Sovereign of Muspelheim' },
  { id: 'ra', slug: 'ra', name: 'Ra', role: 'Myth', mythology: 'Egyptian', portraitUrl: '/assets/char_ra.png', portraitWebpUrl: '/assets/char_ra.webp', portraitAvifUrl: '/assets/char_ra.avif', accentColor: '#f5b82e', tagline: 'Keeper of the Solar Disc' },
  { id: 'murugan', slug: 'murugan', name: 'Murugan', role: 'Myth', mythology: 'Hindu', portraitUrl: '/assets/char_murugan.png', portraitWebpUrl: '/assets/char_murugan.webp', portraitAvifUrl: '/assets/char_murugan.avif', accentColor: '#24b47e', tagline: 'Wielder of the Golden Vel' },
  { id: 'hel', slug: 'hel', name: 'Hel', role: 'Myth', mythology: 'Norse', portraitUrl: '/assets/char_hel.png', portraitWebpUrl: '/assets/char_hel.webp', portraitAvifUrl: '/assets/char_hel.avif', accentColor: '#865cd6', tagline: 'Mistress of Twin Realms' },
  { id: 'artemis', slug: 'artemis', name: 'Artemis', role: 'Myth', mythology: 'Greek', portraitUrl: '/assets/char_artemis.png', portraitWebpUrl: '/assets/char_artemis.webp', portraitAvifUrl: '/assets/char_artemis.avif', accentColor: '#2ea371', tagline: 'Silver Arrow of the Moon' },
  { id: 'loki', slug: 'loki', name: 'Loki', role: 'Champion', mythology: 'Norse', portraitUrl: '/assets/char_loki.png', portraitWebpUrl: '/assets/char_loki.webp', portraitAvifUrl: '/assets/char_loki.avif', accentColor: '#37b864', tagline: 'Master of Shadow Trickery' },
  { id: 'zeus', slug: 'zeus', name: 'Zeus', role: 'Champion', mythology: 'Greek', portraitUrl: '/assets/char_zeus.png', portraitWebpUrl: '/assets/char_zeus.webp', portraitAvifUrl: '/assets/char_zeus.avif', accentColor: '#4eb8ff', tagline: 'Thunder Sovereign of Olympus' },
  { id: 'athena', slug: 'athena', name: 'Athena', role: 'Champion', mythology: 'Greek', portraitUrl: '/assets/char_athena.png', portraitWebpUrl: '/assets/char_athena.webp', portraitAvifUrl: '/assets/char_athena.avif', accentColor: '#4287f5', tagline: 'Tactician of the Aegis' },
  { id: 'thor', slug: 'thor', name: 'Thor', role: 'Champion', mythology: 'Norse', portraitUrl: '/assets/char_thor.png', portraitWebpUrl: '/assets/char_thor.webp', portraitAvifUrl: '/assets/char_thor.avif', accentColor: '#e0632b', tagline: 'Stormbreaker of Asgard' },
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
    daysAgo: 2,
    tags: ['Season 1', 'Community Event'],
    translations: {
      en: {
        title: 'A NEW AGE OF MYTHS',
        summary: 'United Pantheons arrives with seasonal community milestones and balance voting.',
        bodyMarkdown:
          'Welcome to Season 1 of Mini Myths Community!\n\nRally together in **United Pantheons** to unlock community-wide Gold, Moondust, and Myth Box milestones.\n\nCast your daily **Buff or Nerf** vote every UTC day—your independent feedback guides our balance team while monthly reports are revealed only after each cycle ends.',
      },
      es: {
        title: 'UNA NUEVA ERA DE MITOS',
        summary: 'Llegan los Panteones Unidos con hitos de temporada y votación de balance.',
        bodyMarkdown:
          '¡Bienvenido a la Temporada 1 de Mini Myths!\n\nCompleta duelos con la comunidad para desbloquear Oro, Polvo Lunar y Cajas Míticas.',
      },
      ta: {
        title: 'தொன்மங்களின் புதிய யுகம்',
        summary: 'புதிய பருவ சவால்கள் மற்றும் தினசரி சமநிலை வாக்கெடுப்புடன் இணைந்திருங்கள்.',
        bodyMarkdown:
          'Mini Myths சமூகத்திற்கு வரவேற்கிறோம்! உலகளாவிய மோதல்களில் பங்கேற்று தங்கம் மற்றும் நிலவுத் தூள் வெகுமதிகளைப் பெறுங்கள்.',
      },
      hi: {
        title: 'मिथकों का नया युग',
        summary: 'यूनाइटेड पैंथियंस सीज़न और दैनिक बैलेंस वोटिंग के साथ शुरू।',
        bodyMarkdown:
          'Mini Myths कम्युनिटी सीज़न 1 में आपका स्वागत है! सामूहिक ड्यूल पूरे करें और गोल्ड, मूनडस्ट और मिथ बॉक्स अनलॉक करें।',
      },
      ar: {
        title: 'عصر جديد للأساطير',
        summary: 'موسم البانثيون المتحد يصل مع جوائز مجتمعية وتصويت التوازن اليومي.',
        bodyMarkdown:
          'مرحباً بكم في الموسم الأول! تعاونوا في المواجهات الموثقة لفتح مكافآت الذهب وغبار القمر.',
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
    daysAgo: 4,
    tags: ['Balance', 'Fair Play'],
    translations: {
      en: {
        title: 'DAILY BALANCE VOTING OPEN',
        summary: 'Shape the arena meta! Monthly balance breakdowns unlock in the archive after month-end.',
        bodyMarkdown:
          'Every eligible player can nominate **1 Myth or Champion to Buff** and **1 to Nerf** once each UTC day.\n\nTo keep community opinions fair and uninfluenced, live monthly percentages remain completely hidden until the calendar month concludes and the official report publishes to the **Voting Results Archive**.',
      },
    },
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    slug: 'season-one-victory-hunt',
    category: 'update' as const,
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
        summary: 'Refined duel matchmaking, Victory Hunt weekly schedule, and creator spotlight.',
        bodyMarkdown:
          'Version 1.0 brings smoother early-game curves for Hercules and Skadi, clearer duel contribution tracking, and curated Creator guides across English, Tamil, Hindi, and Spanish.',
      },
    },
  },
];

const CREATORS_SEED: CreatorVideo[] = [
  {
    id: '44444444-4444-4444-8444-444444444401',
    title: 'The Ultimate Mini Myths Guide',
    creatorName: 'Mythic Forge',
    creatorChannelUrl: 'https://www.youtube.com/@MiniMythsOfficial',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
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
    id: '44444444-4444-4444-8444-444444444402',
    title: 'Best Beginner Decks',
    creatorName: 'AstraPlays',
    creatorChannelUrl: 'https://www.youtube.com/@MiniMythsOfficial',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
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
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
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
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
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
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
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
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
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

function computeNotifications(state: MockPersistedState): NotificationSummary {
  const unreadAnnouncementIds = ANNOUNCEMENT_SEED.map((a) => a.id).filter(
    (id) => !state.readAnnouncements.includes(id)
  );
  const needsDailyVote = state.dailyVote === null;
  const hasUnvotedPoll = state.pollVoteOptionId === null;
  const newsUnread = unreadAnnouncementIds.length + (needsDailyVote ? 1 : 0) + (hasUnvotedPoll ? 1 : 0);

  const feedIds = CREATORS_SEED.filter((v) => !v.isFeatured).map((v) => v.id);
  const claimableMilestoneIds = ['s1_gold_500', 's1_moondust_100'].filter(
    (id) => !state.claimedMilestones.includes(id)
  );
  const eventsUnread = claimableMilestoneIds.length + 1;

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

  return {
    poll: {
      id: '33333333-3333-4333-8333-333333333301',
      question: 'Which mythology should we explore next?',
      description: 'Help guide upcoming season theming and Myth concepts.',
      closesAt: new Date(now + 12 * 86_400_000).toISOString(),
      secondsRemaining: 12 * 86400,
      hasVoted,
      selectedOptionId: state.pollVoteOptionId,
      ...(hasVoted ? { totalVotes } : {}),
      options: [
        { id: 'opt_greek', label: 'Greek' },
        { id: 'opt_norse', label: 'Norse' },
        { id: 'opt_hindu', label: 'Hindu' },
        { id: 'opt_egyptian', label: 'Egyptian' },
      ].map((o) => {
        if (!hasVoted) return o;
        const count = baseCounts[o.id] ?? 0;
        return {
          ...o,
          voteCount: count,
          percentage: Math.round((count / totalVotes) * 100),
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
      if (requestedLoc && ['en', 'es', 'ta', 'hi', 'ar'].includes(requestedLoc)) {
        state.locale = requestedLoc;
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
            locale: state.locale,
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
      const loc = parsed.searchParams.get('locale') ?? state.locale;
      const items = buildAnnouncements(state, loc);
      const summaryItems: AnnouncementSummary[] = items.map(
        ({ bodyMarkdown: _b, authorDisplay: _a, tags: _t, ...rest }) => rest
      );
      const res: NewsListResponse = {
        carousel: summaryItems,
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
              { characterId: 'loki', characterName: 'Loki', role: 'Champion', portraitUrl: '/assets/char_loki.webp', sharePercent: 31 },
              { characterId: 'artemis', characterName: 'Artemis', role: 'Myth', portraitUrl: '/assets/char_artemis.webp', sharePercent: 22 },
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
              { characterId: 'murugan', characterName: 'Murugan', role: 'Myth', portraitUrl: '/assets/char_murugan.webp', sharePercent: 19 },
              { characterId: 'hel', characterName: 'Hel', role: 'Myth', portraitUrl: '/assets/char_hel.webp', sharePercent: 14 },
            ],
            topNerfs: [
              { characterId: 'loki', characterName: 'Loki', role: 'Champion', portraitUrl: '/assets/char_loki.webp', sharePercent: 29 },
              { characterId: 'surtr', characterName: 'Surtr', role: 'Myth', portraitUrl: '/assets/char_surtr.webp', sharePercent: 20 },
              { characterId: 'zeus', characterName: 'Zeus', role: 'Champion', portraitUrl: '/assets/char_zeus.webp', sharePercent: 13 },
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
      return jsonResponse({ featured: CREATORS_SEED.find((c) => c.isFeatured) ?? null });
    }

    if (endpoint === '/v1/creators/videos' && method === 'GET') {
      const language = parsed.searchParams.get('language') ?? 'All';
      const category = (parsed.searchParams.get('category') ?? 'All') as CreatorCategory;
      const limit = Number(parsed.searchParams.get('limit') ?? '3');
      const feed = CREATORS_SEED.filter((v) => !v.isFeatured);
      const matching = feed.filter(
        (v) =>
          (language === 'All' || v.language === language) &&
          (category === 'All' || v.category === category)
      );
      const items = matching.slice(0, limit);
      const availableLanguages = ['All', ...Array.from(new Set(feed.map((v) => v.language)))];
      const res: CreatorVideosResponse = {
        items,
        nextCursor: matching.length > limit ? String(limit) : null,
        totalMatching: matching.length,
        availableLanguages,
      };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/events/community' && method === 'GET') {
      const now = Date.now();
      const res: SeasonalEventResponse = {
        event: {
          id: '55555555-5555-4555-8555-555555555501',
          seasonCode: 'S1',
          seasonName: 'Season 1',
          title: 'UNITED PANTHEONS',
          description: 'Complete 50,000 duels together!',
          objectiveLabel: 'Verified Duels',
          bannerUrl: '/assets/banner_united_pantheons.png',
          startsAt: new Date(now - 7 * 86_400_000).toISOString(),
          endsAt: new Date(now + 21 * 86_400_000).toISOString(),
          claimGraceEndsAt: new Date(now + 25 * 86_400_000).toISOString(),
          serverNow: new Date(now).toISOString(),
          status: 'active',
          globalProgress: 38420,
          targetCount: 50000,
          minimumContribution: 5,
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
              status: state.claimedMilestones.includes('s1_gold_500') ? 'claimed' : 'claimable',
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
              status: state.claimedMilestones.includes('s1_moondust_100') ? 'claimed' : 'claimable',
              claimedAt: state.claimedMilestones.includes('s1_moondust_100')
                ? new Date(now).toISOString()
                : null,
              receiptId: state.claimedMilestones.includes('s1_moondust_100') ? 'RCP-MOCK-DUST' : null,
            },
            {
              id: 's1_myth_box',
              title: 'Myth Box',
              rewardType: 'myth_box',
              rewardAmount: 1,
              iconUrl: '/assets/reward_myth_box.png',
              targetCount: 50000,
              isBonus: false,
              status: 'locked_progress',
              claimedAt: null,
              receiptId: null,
            },
            {
              id: 's1_bonus_box',
              title: 'Bonus Myth Box',
              rewardType: 'myth_box',
              rewardAmount: 1,
              iconUrl: '/assets/reward_myth_box.png',
              targetCount: 65000,
              isBonus: true,
              status: 'locked_progress',
              claimedAt: null,
              receiptId: null,
            },
          ],
        },
      };
      return jsonResponse(res);
    }

    if (endpoint === '/v1/events/contribution' && method === 'GET') {
      const res: PlayerContributionResponse = {
        eventId: '55555555-5555-4555-8555-555555555501',
        contributionCount: 24,
        minimumRequired: 5,
        isEligible: true,
        remainingToEligibility: 0,
        lastVerifiedMatchAt: new Date(Date.now() - 3600_000).toISOString(),
      };
      return jsonResponse(res);
    }

    if (endpoint.startsWith('/v1/milestones/') && endpoint.endsWith('/claim') && method === 'POST') {
      const milestoneId = decodeURIComponent(endpoint.replace('/v1/milestones/', '').replace('/claim', ''));
      if (!['s1_gold_500', 's1_moondust_100'].includes(milestoneId)) {
        return errResponse(400, 'MILESTONE_LOCKED', 'Milestone target not yet reached.');
      }
      if (!state.claimedMilestones.includes(milestoneId)) {
        state.claimedMilestones.push(milestoneId);
        saveState(state);
      }
      const res: ClaimMilestoneResponse =
        milestoneId === 's1_gold_500'
          ? {
              milestoneId,
              status: 'claimed',
              receiptId: `RCP-${Date.now().toString().slice(-6)}`,
              rewardType: 'gold',
              rewardAmount: 500,
              rewardLabel: '500 Gold',
              claimedAt: new Date().toISOString(),
            }
          : {
              milestoneId,
              status: 'claimed',
              receiptId: `RCP-${Date.now().toString().slice(-6)}`,
              rewardType: 'moondust',
              rewardAmount: 100,
              rewardLabel: '100 Moondust',
              claimedAt: new Date().toISOString(),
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
            iconUrl: '/assets/icon_flame.png',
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
      if (code !== 'MYTHS2026') {
        return errResponse(404, 'CODE_INVALID', 'Invalid or expired code. Try MYTHS2026 in demo mode!');
      }
      if (state.redeemedCodes.includes(code)) {
        return errResponse(409, 'CODE_ALREADY_REDEEMED', 'You have already redeemed MYTHS2026.');
      }
      state.redeemedCodes.push(code);
      saveState(state);
      const res: RedeemCodeResponse = {
        success: true,
        rewardLabel: '250 Gold',
        rewardType: 'gold',
        rewardAmount: 250,
        receiptId: `RDM-${Date.now().toString().slice(-6)}`,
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
      }
      return jsonResponse(computeNotifications(state));
    }

    if (endpoint === '/v1/analytics/events' && method === 'POST') {
      return jsonResponse({ ok: true });
    }

    return errResponse(404, 'MOCK_NOT_FOUND', `Unhandled mock route: ${endpoint}`);
  };
}
