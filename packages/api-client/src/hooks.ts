import {
  ActivePollResponseSchema,
  AnalyticsEventRequestSchema,
  AnnouncementDetailSchema,
  BalanceReportsResponseSchema,
  BalanceVoteStatusSchema,
  BootstrapResponseSchema,
  ClaimMilestoneResponseSchema,
  CreatorVideosResponseSchema,
  FeaturedCreatorResponseSchema,
  FeedbackRequestSchema,
  FeedbackResponseSchema,
  MarkNotificationReadRequestSchema,
  NewsListResponseSchema,
  NotificationSummarySchema,
  PlayerContributionResponseSchema,
  PollArchiveResponseSchema,
  RedeemCodeRequestSchema,
  RedeemCodeResponseSchema,
  RosterResponseSchema,
  SeasonalEventResponseSchema,
  SessionExchangeRequestSchema,
  SessionExchangeResponseSchema,
  SubmitBalanceVoteRequestSchema,
  SubmitPollVoteRequestSchema,
  WeeklyCalendarResponseSchema,
  type AnalyticsEventRequest,
  type CreatorCategory,
  type FeedbackRequest,
  type MarkNotificationReadRequest,
  type RedeemCodeRequest,
  type SessionExchangeRequest,
  type SubmitBalanceVoteRequest,
  type SubmitPollVoteRequest,
} from '@minimyths/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { CommunityApiClient } from './client.js';

export const queryKeys = {
  bootstrap: (locale: string) => ['bootstrap', locale] as const,
  news: (locale: string, cursor?: string | null) => ['news', locale, cursor ?? 'initial'] as const,
  newsDetail: (id: string, locale: string) => ['news', 'detail', id, locale] as const,
  roster: () => ['roster'] as const,
  balanceToday: () => ['balance', 'today'] as const,
  balanceReports: () => ['balance', 'reports'] as const,
  pollActive: () => ['polls', 'active'] as const,
  pollArchive: () => ['polls', 'archive'] as const,
  creatorFeatured: (locale = 'en') => ['creators', 'featured', locale] as const,
  creatorVideos: (locale: string, category: CreatorCategory, limit: number) =>
    ['creators', 'videos', locale, category, limit] as const,
  seasonalEvent: () => ['events', 'community'] as const,
  contribution: () => ['events', 'contribution'] as const,
  calendar: () => ['events', 'calendar'] as const,
  notifications: () => ['notifications'] as const,
};

export function createCommunityHooks(client: CommunityApiClient) {
  return {
    useExchangeSessionMutation: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: async (input: SessionExchangeRequest) => {
          const payload = SessionExchangeRequestSchema.parse(input);
          const res = await client.request('/v1/session/exchange', SessionExchangeResponseSchema, {
            method: 'POST',
            body: payload,
          });
          client.setCsrfToken(res.csrfToken);
          return res;
        },
        onSuccess: async () => {
          await qc.invalidateQueries();
        },
      });
    },

    useBootstrapQuery: (locale: string) =>
      useQuery({
        queryKey: queryKeys.bootstrap(locale),
        queryFn: async () => {
          const res = await client.request(
            `/v1/bootstrap?locale=${encodeURIComponent(locale)}`,
            BootstrapResponseSchema,
            { cacheKey: `bootstrap_${locale}`, allowOfflineFallback: true }
          );
          if (res.csrfToken) client.setCsrfToken(res.csrfToken);
          return res;
        },
        staleTime: 30_000,
      }),

    useNewsQuery: (locale: string) =>
      useQuery({
        queryKey: queryKeys.news(locale),
        queryFn: () =>
          client.request(`/v1/news?locale=${encodeURIComponent(locale)}`, NewsListResponseSchema, {
            cacheKey: `news_${locale}`,
            allowOfflineFallback: true,
          }),
        staleTime: 60_000,
      }),

    useAnnouncementDetailQuery: (id: string | null, locale: string) =>
      useQuery({
        queryKey: queryKeys.newsDetail(id ?? '', locale),
        enabled: Boolean(id),
        queryFn: () =>
          client.request(
            `/v1/news/${encodeURIComponent(id!)}?locale=${encodeURIComponent(locale)}`,
            AnnouncementDetailSchema,
            { cacheKey: `news_detail_${id}_${locale}`, allowOfflineFallback: true }
          ),
      }),

    useRosterQuery: () =>
      useQuery({
        queryKey: queryKeys.roster(),
        queryFn: () =>
          client.request('/v1/roster', RosterResponseSchema, {
            cacheKey: 'roster',
            allowOfflineFallback: true,
          }),
        staleTime: 5 * 60_000,
      }),

    useBalanceVoteStatusQuery: () =>
      useQuery({
        queryKey: queryKeys.balanceToday(),
        queryFn: () =>
          client.request('/v1/balance-votes/today', BalanceVoteStatusSchema, {
            cacheKey: 'balance_today',
            allowOfflineFallback: true,
          }),
        staleTime: 15_000,
      }),

    useSubmitBalanceVoteMutation: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: async (input: SubmitBalanceVoteRequest) => {
          const body = SubmitBalanceVoteRequestSchema.parse(input);
          return client.request('/v1/balance-votes', BalanceVoteStatusSchema, {
            method: 'POST',
            body,
          });
        },
        onSuccess: (updated) => {
          qc.setQueryData(queryKeys.balanceToday(), updated);
          void qc.invalidateQueries({ queryKey: queryKeys.notifications() });
          void qc
            .fetchQuery({
              queryKey: queryKeys.notifications(),
              queryFn: () =>
                client.request('/v1/notifications', NotificationSummarySchema, {
                  cacheKey: 'notifications',
                  allowOfflineFallback: true,
                }),
            })
            .then((summary) => {
              qc.setQueriesData({ queryKey: ['bootstrap'] }, (old: unknown) =>
                old && typeof old === 'object' && 'notifications' in old
                  ? { ...(old as Record<string, unknown>), notifications: summary }
                  : old
              );
            })
            .catch(() => undefined);
        },
      });
    },

    useBalanceReportsQuery: (enabled: boolean) =>
      useQuery({
        queryKey: queryKeys.balanceReports(),
        enabled,
        queryFn: () =>
          client.request('/v1/balance-reports', BalanceReportsResponseSchema, {
            cacheKey: 'balance_reports',
            allowOfflineFallback: true,
          }),
        staleTime: 5 * 60_000,
      }),

    useActivePollQuery: () =>
      useQuery({
        queryKey: queryKeys.pollActive(),
        queryFn: () =>
          client.request('/v1/polls/active', ActivePollResponseSchema, {
            cacheKey: 'poll_active',
            allowOfflineFallback: true,
          }),
        staleTime: 30_000,
      }),

    useSubmitPollVoteMutation: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: async (input: { pollId: string; vote: SubmitPollVoteRequest }) => {
          const body = SubmitPollVoteRequestSchema.parse(input.vote);
          return client.request(
            `/v1/polls/${encodeURIComponent(input.pollId)}/vote`,
            ActivePollResponseSchema,
            { method: 'POST', body }
          );
        },
        onSuccess: (updated) => {
          qc.setQueryData(queryKeys.pollActive(), updated);
          void qc.invalidateQueries({ queryKey: queryKeys.notifications() });
          void qc
            .fetchQuery({
              queryKey: queryKeys.notifications(),
              queryFn: () =>
                client.request('/v1/notifications', NotificationSummarySchema, {
                  cacheKey: 'notifications',
                  allowOfflineFallback: true,
                }),
            })
            .then((summary) => {
              qc.setQueriesData({ queryKey: ['bootstrap'] }, (old: unknown) =>
                old && typeof old === 'object' && 'notifications' in old
                  ? { ...(old as Record<string, unknown>), notifications: summary }
                  : old
              );
            })
            .catch(() => undefined);
        },
      });
    },

    usePollArchiveQuery: (enabled: boolean) =>
      useQuery({
        queryKey: queryKeys.pollArchive(),
        enabled,
        queryFn: () =>
          client.request('/v1/polls/archive', PollArchiveResponseSchema, {
            cacheKey: 'poll_archive',
            allowOfflineFallback: true,
          }),
        staleTime: 5 * 60_000,
      }),

    useFeaturedCreatorQuery: (locale = 'en') =>
      useQuery({
        queryKey: queryKeys.creatorFeatured(locale),
        queryFn: () =>
          client.request(
            `/v1/creators/featured?locale=${encodeURIComponent(locale)}`,
            FeaturedCreatorResponseSchema,
            {
              cacheKey: `creator_featured_${locale}`,
              allowOfflineFallback: true,
            }
          ),
        staleTime: 60_000,
      }),

    useCreatorVideosQuery: (locale: string, category: CreatorCategory, limit: number) =>
      useQuery({
        queryKey: queryKeys.creatorVideos(locale, category, limit),
        queryFn: () => {
          const params = new URLSearchParams({
            locale,
            category,
            limit: String(limit),
          });
          return client.request(`/v1/creators/videos?${params.toString()}`, CreatorVideosResponseSchema, {
            cacheKey: `creators_${locale}_${category}_${limit}`,
            allowOfflineFallback: true,
          });
        },
        staleTime: 60_000,
      }),

    useSeasonalEventQuery: () =>
      useQuery({
        queryKey: queryKeys.seasonalEvent(),
        queryFn: () =>
          client.request('/v1/events/community', SeasonalEventResponseSchema, {
            cacheKey: 'seasonal_event',
            allowOfflineFallback: true,
          }),
        staleTime: 30_000,
      }),

    usePlayerContributionQuery: () =>
      useQuery({
        queryKey: queryKeys.contribution(),
        queryFn: () =>
          client.request('/v1/events/contribution', PlayerContributionResponseSchema, {
            cacheKey: 'player_contribution',
            allowOfflineFallback: true,
          }),
        staleTime: 30_000,
      }),

    useClaimMilestoneMutation: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: async (input: { milestoneId: string; idempotencyKey: string }) => {
          return client.request(
            `/v1/milestones/${encodeURIComponent(input.milestoneId)}/claim`,
            ClaimMilestoneResponseSchema,
            {
              method: 'POST',
              body: { idempotencyKey: input.idempotencyKey },
            }
          );
        },
        onSuccess: async () => {
          await qc.invalidateQueries({ queryKey: queryKeys.seasonalEvent() });
          await qc.invalidateQueries({ queryKey: queryKeys.notifications() });
          void qc
            .fetchQuery({
              queryKey: queryKeys.notifications(),
              queryFn: () =>
                client.request('/v1/notifications', NotificationSummarySchema, {
                  cacheKey: 'notifications',
                  allowOfflineFallback: true,
                }),
            })
            .then((summary) => {
              qc.setQueriesData({ queryKey: ['bootstrap'] }, (old: unknown) =>
                old && typeof old === 'object' && 'notifications' in old
                  ? { ...(old as Record<string, unknown>), notifications: summary }
                  : old
              );
            })
            .catch(() => undefined);
        },
      });
    },

    useWeeklyCalendarQuery: () =>
      useQuery({
        queryKey: queryKeys.calendar(),
        queryFn: () =>
          client.request('/v1/events/calendar', WeeklyCalendarResponseSchema, {
            cacheKey: 'weekly_calendar',
            allowOfflineFallback: true,
          }),
        staleTime: 60_000,
      }),

    useRedeemCodeMutation: () =>
      useMutation({
        mutationFn: async (input: RedeemCodeRequest) => {
          const body = RedeemCodeRequestSchema.parse(input);
          return client.request('/v1/redeem', RedeemCodeResponseSchema, {
            method: 'POST',
            body,
          });
        },
      }),

    useSubmitFeedbackMutation: () =>
      useMutation({
        mutationFn: async (input: FeedbackRequest) => {
          const body = FeedbackRequestSchema.parse(input);
          return client.request('/v1/feedback', FeedbackResponseSchema, {
            method: 'POST',
            body,
          });
        },
      }),

    useNotificationsQuery: () =>
      useQuery({
        queryKey: queryKeys.notifications(),
        queryFn: () =>
          client.request('/v1/notifications', NotificationSummarySchema, {
            cacheKey: 'notifications',
            allowOfflineFallback: true,
          }),
        staleTime: 20_000,
      }),

    useMarkNotificationReadMutation: () => {
      const qc = useQueryClient();
      return useMutation({
        mutationFn: async (input: MarkNotificationReadRequest) => {
          const body = MarkNotificationReadRequestSchema.parse(input);
          return client.request('/v1/notifications/read', NotificationSummarySchema, {
            method: 'POST',
            body,
          });
        },
        onSuccess: (summary) => {
          qc.setQueryData(queryKeys.notifications(), summary);
          qc.setQueriesData({ queryKey: ['bootstrap'] }, (old: unknown) =>
            old && typeof old === 'object' && 'notifications' in old
              ? { ...(old as Record<string, unknown>), notifications: summary }
              : old
          );
        },
      });
    },

    useAnalyticsEventMutation: () =>
      useMutation({
        mutationFn: async (input: AnalyticsEventRequest) => {
          const body = AnalyticsEventRequestSchema.parse(input);
          return client.request('/v1/analytics/events', z.object({ ok: z.boolean() }), {
            method: 'POST',
            body,
          });
        },
      }),
  };
}
