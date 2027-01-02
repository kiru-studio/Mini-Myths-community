import type { Character, RewardBoxTier, WeeklyEvent } from '@minimyths/contracts';
import { useTranslation } from '@minimyths/localization';
import { useMemo } from 'react';
import { communityHooks } from '../context/CommunityContext.js';
import type { ScreenEntry } from '../context/NavigationContext.js';
import { FullScreenRewardOpening, type RewardOpeningPayload } from './FullScreenRewardOpening.js';
import {
  ArticleReaderScreen,
  BalanceReportsScreen,
  CharacterPickerScreen,
  NewsArchiveScreen,
  PollArchiveScreen,
  WeeklyEventScreen,
} from './SecondaryScreens.js';

export interface SecondaryScreenHostProps {
  stack: ScreenEntry[];
  rewardOpening: RewardOpeningPayload | null;
  locale: string;
  authenticated: boolean;
  reducedMotion: boolean;
  appPaused: boolean;
  onPopScreen: () => void;
  onPushScreen: (entry: ScreenEntry) => void;
  onUpdateTopScreen: (updater: (prev: ScreenEntry) => ScreenEntry) => void;
  onCloseReward: () => void;
  onCloseCommunity: () => void;
  onJumpToTab: (tab: 'news' | 'creators' | 'events') => void;
  onGoToHomeEvent: (week: WeeklyEvent) => void;
}

export default function SecondaryScreenHost({
  stack,
  rewardOpening,
  locale,
  authenticated,
  reducedMotion,
  appPaused,
  onPopScreen,
  onPushScreen,
  onUpdateTopScreen,
  onCloseReward,
  onCloseCommunity,
  onJumpToTab,
  onGoToHomeEvent,
}: SecondaryScreenHostProps) {
  const { t } = useTranslation();

  const topScreen = stack.length > 0 ? stack[stack.length - 1] : null;
  const newsQuery = communityHooks.useNewsQuery(locale);
  const rosterQuery = communityHooks.useRosterQuery();
  const notificationsQuery = communityHooks.useNotificationsQuery();
  const markReadMutation = communityHooks.useMarkNotificationReadMutation();
  const analyticsMutation = communityHooks.useAnalyticsEventMutation();

  const articleId = topScreen?.id === 'article' ? topScreen.articleId : null;
  const detailQuery = communityHooks.useAnnouncementDetailQuery(articleId, locale);
  const reportsQuery = communityHooks.useBalanceReportsQuery(topScreen?.id === 'balance_reports');
  const pollArchiveQuery = communityHooks.usePollArchiveQuery(topScreen?.id === 'poll_archive');

  const charactersById = useMemo(() => {
    const map = new Map<string, Character>();
    for (const c of rosterQuery.data?.characters ?? []) {
      map.set(c.id.toLowerCase(), c);
    }
    return map;
  }, [rosterQuery.data]);

  const unreadIds = useMemo(
    () => new Set(notificationsQuery.data?.tabs.news.unreadAnnouncementIds ?? []),
    [notificationsQuery.data]
  );

  const backLabel = t('common.back');
  const closeLabel = t('common.close');

  const boxTierNames: Record<RewardBoxTier, string> = {
    wooden: t('events.boxTierNames.wooden'),
    stone: t('events.boxTierNames.stone'),
    royal: t('events.boxTierNames.royal'),
    crystal: t('events.boxTierNames.crystal'),
    olympus: t('events.boxTierNames.olympus'),
    gift: t('events.boxTierNames.gift'),
  };

  return (
    <>
      {topScreen?.id === 'news_archive' && (
        <NewsArchiveScreen
          items={newsQuery.data?.items ?? []}
          unreadIds={unreadIds}
          locale={locale}
          backLabel={backLabel}
          closeLabel={closeLabel}
          initialScrollTop={topScreen.scrollTop}
          onScrollPositionChange={(scrollTop) =>
            onUpdateTopScreen((prev) =>
              prev.id === 'news_archive' ? { ...prev, scrollTop } : prev
            )
          }
          onOpenArticle={(id) => {
            if (authenticated) {
              markReadMutation.mutate({ targetType: 'announcement', targetId: id });
            }
            analyticsMutation.mutate({
              eventName: 'announcement_opened',
              tab: 'news',
              metadata: { id },
            });
            onPushScreen({
              id: 'article',
              articleId: id,
              savedWindowY: topScreen.savedWindowY,
            });
          }}
          onBack={onPopScreen}
          onCloseCommunity={onCloseCommunity}
        />
      )}

      {topScreen?.id === 'article' && (
        <ArticleReaderScreen
          article={detailQuery.data}
          isLoading={detailQuery.isLoading}
          isError={detailQuery.isError}
          charactersById={charactersById}
          locale={locale}
          backLabel={backLabel}
          closeLabel={closeLabel}
          onRetry={() => void detailQuery.refetch()}
          onBack={onPopScreen}
          onCloseCommunity={onCloseCommunity}
          onJumpToTab={onJumpToTab}
        />
      )}

      {topScreen?.id === 'balance_reports' && (
        <BalanceReportsScreen
          reports={reportsQuery.data?.reports ?? []}
          selectedMonthKey={topScreen.monthKey}
          isLoading={reportsQuery.isLoading}
          isError={reportsQuery.isError}
          charactersById={charactersById}
          backLabel={backLabel}
          closeLabel={closeLabel}
          onSelectMonth={(monthKey) =>
            onUpdateTopScreen((prev) =>
              prev.id === 'balance_reports' ? { ...prev, monthKey } : prev
            )
          }
          onRetry={() => void reportsQuery.refetch()}
          onBack={onPopScreen}
          onCloseCommunity={onCloseCommunity}
        />
      )}

      {topScreen?.id === 'poll_archive' && (
        <PollArchiveScreen
          polls={pollArchiveQuery.data?.polls ?? []}
          isLoading={pollArchiveQuery.isLoading}
          isError={pollArchiveQuery.isError}
          locale={locale}
          backLabel={backLabel}
          closeLabel={closeLabel}
          onRetry={() => void pollArchiveQuery.refetch()}
          onBack={onPopScreen}
          onCloseCommunity={onCloseCommunity}
        />
      )}

      {topScreen?.id === 'weekly_event' && (
        <WeeklyEventScreen
          week={topScreen.week}
          locale={locale}
          backLabel={backLabel}
          closeLabel={closeLabel}
          onBack={onPopScreen}
          onCloseCommunity={onCloseCommunity}
          onGoToHomeEvent={onGoToHomeEvent}
        />
      )}

      {topScreen?.id === 'character_picker' && (
        <CharacterPickerScreen
          mode={topScreen.mode}
          roster={rosterQuery.data?.characters ?? []}
          initialCandidateId={topScreen.initialCharId}
          oppositeAssignedId={topScreen.oppositeCharId}
          backLabel={backLabel}
          closeLabel={closeLabel}
          onConfirm={(charId) => {
            topScreen.onConfirm(charId);
            onPopScreen();
          }}
          onBack={onPopScreen}
          onCloseCommunity={onCloseCommunity}
        />
      )}

      {rewardOpening && (
        <FullScreenRewardOpening
          payload={rewardOpening}
          locale={locale}
          reducedMotion={reducedMotion}
          appPaused={appPaused}
          youGotLabel={t('events.youGot')}
          collectLabel={t('events.collect')}
          continueLabel={t('common.continue')}
          tapOpenLabel={t('events.tapToOpen')}
          tapAgainLabel={t('events.tapAgain')}
          oneMoreLabel={t('events.oneMore')}
          boxTierNames={boxTierNames}
          onComplete={onCloseReward}
        />
      )}
    </>
  );
}
