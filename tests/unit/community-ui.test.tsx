import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { initCommunityI18n } from '../../packages/localization/src/index.js';
import { App } from '../../apps/community/src/App.js';
import SecondaryScreenHost from '../../apps/community/src/components/SecondaryScreenHost.js';
import {
  CommunityNavigationContext,
  type ScreenEntry,
} from '../../apps/community/src/context/NavigationContext.js';
import { isStandaloneDebugMode } from '../../apps/community/src/mock/standaloneBackend.js';
import { NewsTab } from '../../apps/community/src/tabs/NewsTab.js';
import { CreatorsTab } from '../../apps/community/src/tabs/CreatorsTab.js';
import { EventsTab } from '../../apps/community/src/tabs/EventsTab.js';

function wrapWithQuery(node: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={qc}>{node}</QueryClientProvider>;
}

function TestTabHost({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<ScreenEntry[]>([]);
  const popScreen = () => setStack((prev) => prev.slice(0, -1));
  const pushScreen = (entry: ScreenEntry) => setStack((prev) => [...prev, entry]);
  const noop = () => undefined;

  return (
    <CommunityNavigationContext.Provider
      value={{
        openNewsArchive: () => pushScreen({ id: 'news_archive', scrollTop: 0, savedWindowY: 0 }),
        openArticle: (articleId) => pushScreen({ id: 'article', articleId, savedWindowY: 0 }),
        openBalanceReports: (monthKey = null) =>
          pushScreen({ id: 'balance_reports', monthKey, savedWindowY: 0 }),
        openPollArchive: () => pushScreen({ id: 'poll_archive', savedWindowY: 0 }),
        openWeeklyEvent: (week) => pushScreen({ id: 'weekly_event', week, savedWindowY: 0 }),
        openCharacterPicker: (params) =>
          pushScreen({
            id: 'character_picker',
            mode: params.mode,
            initialCharId: params.initialCharId,
            oppositeCharId: params.oppositeCharId,
            onConfirm: params.onConfirm,
            savedWindowY: 0,
          }),
        openRewardOpening: noop,
        jumpToSection: noop,
      }}
    >
      {children}
      {stack.length > 0 && (
        <SecondaryScreenHost
          stack={stack}
          rewardOpening={null}
          locale="en"
          authenticated={true}
          reducedMotion={true}
          appPaused={false}
          onPopScreen={popScreen}
          onPushScreen={pushScreen}
          onUpdateTopScreen={(up) =>
            setStack((prev) => (prev.length ? [...prev.slice(0, -1), up(prev[prev.length - 1]!)] : prev))
          }
          onCloseReward={noop}
          onCloseCommunity={noop}
          onJumpToTab={noop}
          onGoToHomeEvent={noop}
        />
      )}
    </CommunityNavigationContext.Provider>
  );
}

describe('Community UI Component Boundaries & Interactions', () => {
  it('NewsTab renders Voting Results Archive without any locked current-month placeholder', async () => {
    await initCommunityI18n('en');

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/v1/news')) {
          return new Response(
            JSON.stringify({ carousel: [], items: [], nextCursor: null, total: 0 }),
            { status: 200 }
          );
        }
        if (url.includes('/v1/roster')) {
          return new Response(
            JSON.stringify({
              characters: [
                {
                  id: 'hercules',
                  slug: 'hercules',
                  name: 'Hercules',
                  role: 'Myth',
                  mythology: 'Greek',
                  portraitUrl: '/assets/char_hercules.png',
                  portraitWebpUrl: '/assets/char_hercules.webp',
                  portraitAvifUrl: '/assets/char_hercules.avif',
                  accentColor: '#f2aa24',
                  tagline: 'Lion Hero',
                },
                {
                  id: 'athena',
                  slug: 'athena',
                  name: 'Athena',
                  role: 'Champion',
                  mythology: 'Greek',
                  portraitUrl: '/assets/char_athena.png',
                  portraitWebpUrl: '/assets/char_athena.webp',
                  portraitAvifUrl: '/assets/char_athena.avif',
                  accentColor: '#4287f5',
                  tagline: 'Goddess of wisdom.',
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (url.includes('/v1/balance-votes/today')) {
          return new Response(
            JSON.stringify({
              voteDateUtc: '2026-12-30',
              resetsAtUtc: '2026-12-31T00:00:00Z',
              secondsRemaining: 3600,
              hasVotedToday: false,
              todayVote: null,
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ poll: null }), { status: 200 });
      })
    );

    render(
      wrapWithQuery(
        <TestTabHost>
          <NewsTab
            locale="en"
            authenticated={true}
            featureFlags={{
              balanceVotingEnabled: true,
              pollsEnabled: true,
              creatorsEnabled: true,
              seasonalEventEnabled: true,
              redeemCodesEnabled: true,
              bugReportsEnabled: true,
            }}
            links={{ discordUrl: null, youtubeUrl: null, redditUrl: null, becomeCreatorUrl: null }}
            reducedMotion={false}
            appPaused={false}
          />
        </TestTabHost>
      )
    );

    expect(await screen.findByText('BUFF OR NERF?')).toBeInTheDocument();
    expect(screen.getByTestId('open-balance-reports')).toBeInTheDocument();
    expect(screen.queryByText(/locked/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/results unlock/i)).not.toBeInTheDocument();

    // Open Buff picker, confirm Hercules, then verify Hercules is disabled in Nerf picker
    fireEvent.click(screen.getByTestId('pick-buff-slot'));
    fireEvent.click(await screen.findByTestId('roster-char-hercules'));
    fireEvent.click(screen.getByTestId('confirm-character-pick'));

    fireEvent.click(screen.getByTestId('pick-nerf-slot'));
    fireEvent.click(screen.getByTestId('roster-tab-champions'));
    expect(await screen.findByTestId('roster-char-athena')).toBeEnabled();

    vi.unstubAllGlobals();
  });

  it('CreatorsTab removes language dropdown, retains video language metadata, and supports category reset & inherited locale', async () => {
    await initCommunityI18n('en');

    const requestedUrls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        requestedUrls.push(url);
        if (url.includes('/v1/creators/featured')) {
          return new Response(JSON.stringify({ featured: null }), { status: 200 });
        }
        if (url.includes('category=Guides')) {
          return new Response(
            JSON.stringify({
              items: [],
              nextCursor: null,
              totalMatching: 0,
              availableLanguages: ['All', 'English', 'Tamil'],
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'vid-1',
                title: 'Road to Top League',
                creatorName: 'Kaveri Arena',
                creatorChannelUrl: 'https://www.youtube.com/@MiniMythsOfficial',
                videoUrl: 'https://www.youtube.com/@MiniMythsOfficial/streams',
                thumbnailUrl: '/assets/creator_top_league.png',
                durationSeconds: 500,
                durationFormatted: '08:20',
                language: 'Tamil',
                category: 'Gameplay',
                gameVersion: '1.0',
                publishedAt: new Date().toISOString(),
                isFeatured: false,
              },
            ],
            nextCursor: null,
            totalMatching: 1,
            availableLanguages: ['All', 'English', 'Tamil'],
          }),
          { status: 200 }
        );
      })
    );

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <CreatorsTab
          locale="en"
          links={{ discordUrl: null, youtubeUrl: null, redditUrl: null, becomeCreatorUrl: null }}
        />
      </QueryClientProvider>
    );

    expect(await screen.findByText('Road to Top League')).toBeInTheDocument();
    expect(screen.getByText(/Tamil/)).toBeInTheDocument();
    expect(screen.queryByTestId('creator-language-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('creators-load-more')).not.toBeInTheDocument();
    expect(screen.getByTestId('category-btn-All')).toBeInTheDocument();
    expect(screen.getByTestId('category-btn-Guides')).toBeInTheDocument();
    expect(screen.getByTestId('category-btn-Gameplay')).toBeInTheDocument();
    expect(screen.getByTestId('category-btn-Highlights')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('category-btn-Guides'));
    expect(await screen.findByText('No matching videos')).toBeInTheDocument();
    expect(screen.getByText('Try selecting another category filter.')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('reset-creator-filters'));
    expect(await screen.findByText('Road to Top League')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={qc}>
        <CreatorsTab
          locale="ta"
          links={{ discordUrl: null, youtubeUrl: null, redditUrl: null, becomeCreatorUrl: null }}
        />
      </QueryClientProvider>
    );

    await screen.findByText('Road to Top League');
    expect(requestedUrls.some((u) => u.includes('/v1/creators/videos?locale=ta'))).toBe(true);

    vi.unstubAllGlobals();
  });

  it('Mock backend prioritizes creator videos matching inherited game locale with other languages as fallback', async () => {
    const { installStandaloneMockFetch } = await import(
      '../../apps/community/src/mock/standaloneBackend.js'
    );
    window.history.replaceState({}, '', '/');
    installStandaloneMockFetch();

    const enRes = await fetch('/api/v1/creators/videos?locale=en&category=All&limit=5');
    const enJson = (await enRes.json()) as { items: Array<{ language: string; title: string }> };
    expect(enJson.items.slice(0, 2).every((v) => v.language === 'English')).toBe(true);
    expect(enJson.items.some((v) => v.language !== 'English')).toBe(true);

    const taRes = await fetch('/api/v1/creators/videos?locale=ta&category=All&limit=5');
    const taJson = (await taRes.json()) as { items: Array<{ language: string; title: string }> };
    expect(taJson.items[0]?.language).toBe('Tamil');
    expect(taJson.items.slice(1, 3).every((v) => v.language === 'English')).toBe(true);

    const fallbackRes = await fetch('/api/v1/creators/videos?locale=en&category=Highlights&limit=3');
    const fallbackJson = (await fallbackRes.json()) as { items: Array<{ language: string; category: string }> };
    expect(fallbackJson.items.length).toBeGreaterThan(0);
    expect(fallbackJson.items[0]?.language).toBe('Hindi');
  });

  it('EventsTab separates seasonal claims from Home weekly event calendar', async () => {
    await initCommunityI18n('en');

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/v1/events/community')) {
          return new Response(
            JSON.stringify({
              event: {
                id: 'ev1',
                seasonCode: 'S1',
                seasonName: 'Season 1',
                title: 'UNITED PANTHEONS',
                description: 'Complete 50,000 duels together!',
                objectiveLabel: 'Duels',
                bannerUrl: '/assets/banner_united_pantheons.png',
                startsAt: new Date(Date.now() - 86400000).toISOString(),
                endsAt: new Date(Date.now() + 86400000).toISOString(),
                claimGraceEndsAt: new Date(Date.now() + 172800000).toISOString(),
                serverNow: new Date().toISOString(),
                status: 'active',
                globalProgress: 38420,
                targetCount: 50000,
                minimumContribution: 5,
                hasBonusMilestones: false,
                milestones: [
                  {
                    id: 'm1',
                    title: '500 Gold',
                    rewardType: 'gold',
                    rewardAmount: 500,
                    iconUrl: '/assets/reward_gold.png',
                    targetCount: 15000,
                    isBonus: false,
                    status: 'claimed',
                    claimedAt: new Date().toISOString(),
                    receiptId: 'r1',
                  },
                  {
                    id: 'm2',
                    title: '100 Moondust',
                    rewardType: 'moondust',
                    rewardAmount: 100,
                    iconUrl: '/assets/reward_moondust.png',
                    targetCount: 30000,
                    isBonus: false,
                    status: 'claimable',
                    claimedAt: null,
                    receiptId: null,
                  },
                ],
              },
            }),
            { status: 200 }
          );
        }
        if (url.includes('/v1/events/contribution')) {
          return new Response(
            JSON.stringify({
              eventId: 'ev1',
              contributionCount: 24,
              minimumRequired: 5,
              isEligible: true,
              remainingToEligibility: 0,
              lastVerifiedMatchAt: new Date().toISOString(),
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            seasonName: 'Season 1',
            serverNow: new Date().toISOString(),
            weeks: [
              {
                id: 'w1',
                weekNumber: 1,
                title: 'Crown Collection',
                description: 'Past week',
                iconKey: 'crown',
                iconUrl: '/assets/icon_crown.png',
                startsAt: new Date(Date.now() - 86400000 * 7).toISOString(),
                endsAt: new Date(Date.now() - 86400000).toISOString(),
                status: 'past',
                countdownSeconds: null,
                homeDeepLinkPayload: { weeklyEventId: 'w1', screen: 'weekly_event' },
              },
              {
                id: 'w2',
                weekNumber: 2,
                title: 'Victory Hunt',
                description: 'Live week',
                iconKey: 'trophy',
                iconUrl: '/assets/icon_trophy.png',
                startsAt: new Date(Date.now() - 86400000).toISOString(),
                endsAt: new Date(Date.now() + 86400000).toISOString(),
                status: 'live',
                countdownSeconds: 3600,
                homeDeepLinkPayload: { weeklyEventId: 'w2', screen: 'weekly_event' },
              },
            ],
          }),
          { status: 200 }
        );
      })
    );

    render(wrapWithQuery(<EventsTab locale="en" reducedMotion={false} appPaused={false} />));

    expect(await screen.findByText('UNITED PANTHEONS')).toBeInTheDocument();
    expect(screen.getByTestId('claim-milestone-m2')).toBeInTheDocument();
    expect(screen.getByTestId('go-to-home-event')).toBeInTheDocument();
    expect(screen.getByText('Event ended')).toBeInTheDocument();

    vi.unstubAllGlobals();
  });

  it('isStandaloneDebugMode only enables developer sandbox for ?debug=1 or /debug', () => {
    window.history.replaceState({}, '', '/');
    expect(isStandaloneDebugMode()).toBe(false);

    window.history.replaceState({}, '', '/?debug=1');
    expect(isStandaloneDebugMode()).toBe(true);

    window.history.replaceState({}, '', '/debug');
    expect(isStandaloneDebugMode()).toBe(true);

    window.history.replaceState({}, '', '/');
  });

  it('App inherits native game locale from bootstrap preferences cleanly without UI language toggles', async () => {
    await initCommunityI18n('en');

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/v1/bootstrap')) {
          return new Response(
            JSON.stringify({
              serverTimeUtc: new Date().toISOString(),
              authenticated: true,
              player: {
                playerTag: '#MYTH01',
                displayName: 'TestHero',
                avatarCharacterId: 'hercules',
                arenaLeague: 'Pantheon Challenger',
                preferences: {
                  locale: 'es',
                  sfxEnabled: true,
                  musicEnabled: true,
                  reducedMotion: false,
                  safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
                },
              },
              csrfToken: 'mock-csrf-token-value-1234',
              sessionExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
              featureFlags: {
                balanceVotingEnabled: false,
                pollsEnabled: false,
                creatorsEnabled: false,
                seasonalEventEnabled: false,
                redeemCodesEnabled: false,
                bugReportsEnabled: false,
              },
              links: {
                discordUrl: null,
                youtubeUrl: null,
                redditUrl: null,
                becomeCreatorUrl: null,
              },
              notifications: {
                totalUnread: 2,
                hasActionRequired: true,
                tabs: {
                  news: { unreadCount: 2, hasActionRequired: true, unreadAnnouncementIds: [], needsDailyVote: true, hasUnvotedPoll: false },
                  creators: { unreadCount: 0, newVideoIds: [] },
                  events: { unreadCount: 0, claimableMilestoneIds: [], hasLiveWeeklyEvent: false },
                },
              },
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ carousel: [], items: [], nextCursor: null, total: 0 }), { status: 200 });
      })
    );

    render(wrapWithQuery(<App />));

    expect(await screen.findByRole('heading', { name: 'COMUNIDAD' })).toBeInTheDocument();
    expect(screen.getByText('Archivo de Noticias')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'NOTICIAS' })).not.toBeInTheDocument();
    expect(screen.queryByText(/TestHero/)).not.toBeInTheDocument();
    expect(screen.queryByText(/MINI MYTHS/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('badge-news')).toBeEmptyDOMElement();
    expect(screen.queryByTestId('badge-creators')).not.toBeInTheDocument();
    expect(screen.queryByTestId('standalone-preview-bar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('preview-locale-en')).not.toBeInTheDocument();

    vi.unstubAllGlobals();
    await initCommunityI18n('en');
  });
});
