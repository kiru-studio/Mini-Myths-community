import { z } from 'zod';
import {
  CommunityTabSchema,
  DevicePlatformSchema,
  FeatureFlagsSchema,
  httpsOnlyUrlSchema,
  PlayerPreferencesSchema,
  relativeOrHttpsAssetUrlSchema,
  SupportedLocaleSchema,
} from './common.js';

// --- Session & Identity ---

export const PlayerIdentitySchema = z.object({
  playerTag: z.string().min(2).max(32),
  displayName: z.string().min(1).max(40),
  avatarCharacterId: z.string().min(1).max(64),
  arenaLeague: z.string().min(1).max(48).default('Pantheon Challenger'),
  preferences: PlayerPreferencesSchema,
});
export type PlayerIdentity = z.infer<typeof PlayerIdentitySchema>;

export const SessionExchangeRequestSchema = z.object({
  grant: z.string().min(16).max(512),
  platform: DevicePlatformSchema.default('web'),
  appVersion: z.string().min(1).max(32).default('1.0.0'),
  locale: SupportedLocaleSchema.optional(),
});
export type SessionExchangeRequest = z.infer<typeof SessionExchangeRequestSchema>;

export const SessionExchangeResponseSchema = z.object({
  csrfToken: z.string().min(16),
  expiresAt: z.string().datetime(),
  player: PlayerIdentitySchema,
});
export type SessionExchangeResponse = z.infer<typeof SessionExchangeResponseSchema>;

// --- Notifications ---

export const NotificationSummarySchema = z.object({
  totalUnread: z.number().int().min(0),
  hasActionRequired: z.boolean(),
  tabs: z.object({
    news: z.object({
      unreadCount: z.number().int().min(0),
      hasActionRequired: z.boolean(),
      unreadAnnouncementIds: z.array(z.string()),
      needsDailyVote: z.boolean(),
      hasUnvotedPoll: z.boolean(),
    }),
    creators: z.object({
      unreadCount: z.number().int().min(0),
      newVideoIds: z.array(z.string()),
    }),
    events: z.object({
      unreadCount: z.number().int().min(0),
      claimableMilestoneIds: z.array(z.string()),
      hasLiveWeeklyEvent: z.boolean(),
    }),
  }),
});
export type NotificationSummary = z.infer<typeof NotificationSummarySchema>;

export const MarkNotificationReadRequestSchema = z.object({
  targetType: z.enum(['announcement', 'creator_video', 'tab']),
  targetId: z.string().min(1).max(128),
});
export type MarkNotificationReadRequest = z.infer<typeof MarkNotificationReadRequestSchema>;

// --- Bootstrap ---

export const SocialLinksSchema = z.object({
  discordUrl: httpsOnlyUrlSchema.nullable(),
  youtubeUrl: httpsOnlyUrlSchema.nullable(),
  redditUrl: httpsOnlyUrlSchema.nullable(),
  becomeCreatorUrl: httpsOnlyUrlSchema.nullable(),
});
export type SocialLinks = z.infer<typeof SocialLinksSchema>;

export const BootstrapResponseSchema = z.object({
  serverTimeUtc: z.string().datetime(),
  authenticated: z.boolean(),
  player: PlayerIdentitySchema.nullable(),
  csrfToken: z.string().nullable(),
  sessionExpiresAt: z.string().datetime().nullable(),
  featureFlags: FeatureFlagsSchema,
  links: SocialLinksSchema,
  notifications: NotificationSummarySchema,
});
export type BootstrapResponse = z.infer<typeof BootstrapResponseSchema>;

// --- News & Announcements ---

export const NewsCategorySchema = z.enum([
  'update',
  'patch_notes',
  'sneak_peek',
  'balance',
  'season',
  'service',
]);
export type NewsCategory = z.infer<typeof NewsCategorySchema>;

export const AnnouncementSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  category: NewsCategorySchema,
  title: z.string(),
  summary: z.string(),
  heroImageUrl: relativeOrHttpsAssetUrlSchema,
  heroWebpUrl: relativeOrHttpsAssetUrlSchema.optional(),
  heroAvifUrl: relativeOrHttpsAssetUrlSchema.optional(),
  heroAccent: z.string(),
  pinned: z.boolean(),
  priority: z.number().int(),
  publishedAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable(),
  locale: SupportedLocaleSchema,
  isRead: z.boolean(),
});
export type AnnouncementSummary = z.infer<typeof AnnouncementSummarySchema>;

export const AnnouncementDetailSchema = AnnouncementSummarySchema.extend({
  bodyMarkdown: z.string(),
  authorDisplay: z.string(),
  tags: z.array(z.string()),
});
export type AnnouncementDetail = z.infer<typeof AnnouncementDetailSchema>;

export const NewsListResponseSchema = z.object({
  carousel: z.array(AnnouncementSummarySchema),
  items: z.array(AnnouncementSummarySchema),
  nextCursor: z.string().nullable(),
  total: z.number().int().min(0),
});
export type NewsListResponse = z.infer<typeof NewsListResponseSchema>;

// --- Character Roster ---

export const CharacterRoleSchema = z.enum(['Myth', 'Champion']);
export type CharacterRole = z.infer<typeof CharacterRoleSchema>;

export const CharacterSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  role: CharacterRoleSchema,
  mythology: z.string(),
  portraitUrl: relativeOrHttpsAssetUrlSchema,
  portraitWebpUrl: relativeOrHttpsAssetUrlSchema,
  portraitAvifUrl: relativeOrHttpsAssetUrlSchema,
  accentColor: z.string(),
  tagline: z.string(),
});
export type Character = z.infer<typeof CharacterSchema>;

export const RosterResponseSchema = z.object({
  characters: z.array(CharacterSchema),
});
export type RosterResponse = z.infer<typeof RosterResponseSchema>;

// --- Daily Buff or Nerf Voting (NO current-month leaks permitted) ---

export const BalanceVoteStatusSchema = z
  .object({
    voteDateUtc: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    resetsAtUtc: z.string().datetime(),
    secondsRemaining: z.number().int().min(0),
    hasVotedToday: z.boolean(),
    todayVote: z
      .object({
        buffCharacterId: z.string(),
        nerfCharacterId: z.string(),
      })
      .nullable(),
  })
  .strict();
export type BalanceVoteStatus = z.infer<typeof BalanceVoteStatusSchema>;

export const SubmitBalanceVoteRequestSchema = z
  .object({
    buffCharacterId: z.string().min(1).max(64),
    nerfCharacterId: z.string().min(1).max(64),
  })
  .refine((data) => data.buffCharacterId !== data.nerfCharacterId, {
    message: 'Buff and Nerf characters must be different',
  });
export type SubmitBalanceVoteRequest = z.infer<typeof SubmitBalanceVoteRequestSchema>;

export const ReportCharacterEntrySchema = z.object({
  characterId: z.string(),
  characterName: z.string(),
  role: CharacterRoleSchema,
  portraitUrl: relativeOrHttpsAssetUrlSchema,
  sharePercent: z.number().min(0).max(100),
});

export const PublishedBalanceReportSchema = z.object({
  id: z.string(),
  monthKey: z.string().regex(/^\d{4}-\d{2}$/),
  monthLabel: z.string(),
  publishedAt: z.string().datetime(),
  participationTier: z.string(),
  topBuffs: z.array(ReportCharacterEntrySchema),
  topNerfs: z.array(ReportCharacterEntrySchema),
  developerSummary: z.string().nullable(),
});
export type PublishedBalanceReport = z.infer<typeof PublishedBalanceReportSchema>;

export const BalanceReportsResponseSchema = z.object({
  reports: z.array(PublishedBalanceReportSchema),
});
export type BalanceReportsResponse = z.infer<typeof BalanceReportsResponseSchema>;

// --- General Community Polls ---

export const PollOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  voteCount: z.number().int().min(0).optional(),
  percentage: z.number().min(0).max(100).optional(),
});
export type PollOption = z.infer<typeof PollOptionSchema>;

export const ActivePollSchema = z.object({
  id: z.string(),
  question: z.string(),
  description: z.string().nullable(),
  closesAt: z.string().datetime(),
  secondsRemaining: z.number().int().min(0),
  hasVoted: z.boolean(),
  selectedOptionId: z.string().nullable(),
  totalVotes: z.number().int().min(0).optional(),
  options: z.array(PollOptionSchema),
});
export type ActivePoll = z.infer<typeof ActivePollSchema>;

export const ActivePollResponseSchema = z.object({
  poll: ActivePollSchema.nullable(),
});
export type ActivePollResponse = z.infer<typeof ActivePollResponseSchema>;

export const SubmitPollVoteRequestSchema = z.object({
  optionId: z.string().min(1).max(64),
});
export type SubmitPollVoteRequest = z.infer<typeof SubmitPollVoteRequestSchema>;

export const ArchivedPollSchema = z.object({
  id: z.string(),
  question: z.string(),
  closedAt: z.string().datetime(),
  totalVotes: z.number().int().min(0),
  options: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      voteCount: z.number().int().min(0),
      percentage: z.number().min(0).max(100),
    })
  ),
});
export type ArchivedPoll = z.infer<typeof ArchivedPollSchema>;

export const PollArchiveResponseSchema = z.object({
  polls: z.array(ArchivedPollSchema),
});
export type PollArchiveResponse = z.infer<typeof PollArchiveResponseSchema>;

// --- Creators Tab ---

export const CreatorCategorySchema = z.enum(['All', 'Guides', 'Gameplay', 'Highlights']);
export type CreatorCategory = z.infer<typeof CreatorCategorySchema>;

export const CreatorVideoSchema = z.object({
  id: z.string(),
  title: z.string(),
  creatorName: z.string(),
  creatorChannelUrl: httpsOnlyUrlSchema,
  videoUrl: httpsOnlyUrlSchema,
  thumbnailUrl: relativeOrHttpsAssetUrlSchema,
  thumbnailWebpUrl: relativeOrHttpsAssetUrlSchema.optional(),
  durationSeconds: z.number().int().positive(),
  durationFormatted: z.string(),
  language: z.string(),
  category: z.enum(['Guides', 'Gameplay', 'Highlights']),
  gameVersion: z.string(),
  publishedAt: z.string().datetime(),
  isFeatured: z.boolean(),
});
export type CreatorVideo = z.infer<typeof CreatorVideoSchema>;

export const FeaturedCreatorResponseSchema = z.object({
  featured: CreatorVideoSchema.nullable(),
  featuredList: z.array(CreatorVideoSchema).optional(),
});
export type FeaturedCreatorResponse = z.infer<typeof FeaturedCreatorResponseSchema>;

export const CreatorVideosResponseSchema = z.object({
  items: z.array(CreatorVideoSchema),
  nextCursor: z.string().nullable(),
  totalMatching: z.number().int().min(0),
  availableLanguages: z.array(z.string()),
});
export type CreatorVideosResponse = z.infer<typeof CreatorVideosResponseSchema>;

// --- Events Tab ---

export const MilestoneRewardStatusSchema = z.enum([
  'claimed',
  'claimable',
  'locked_progress',
  'locked_ineligible',
  'expired',
  'pending_reconciliation',
]);
export type MilestoneRewardStatus = z.infer<typeof MilestoneRewardStatusSchema>;

export const CommunityMilestoneSchema = z.object({
  id: z.string(),
  title: z.string(),
  rewardType: z.enum(['gold', 'moondust', 'myth_box', 'gems', 'bundle']),
  rewardAmount: z.number().int().positive(),
  iconUrl: relativeOrHttpsAssetUrlSchema,
  targetCount: z.number().int().positive(),
  isBonus: z.boolean(),
  status: MilestoneRewardStatusSchema,
  claimedAt: z.string().datetime().nullable(),
  receiptId: z.string().nullable(),
});
export type CommunityMilestone = z.infer<typeof CommunityMilestoneSchema>;

export const SeasonalEventSchema = z.object({
  id: z.string(),
  seasonCode: z.string(),
  seasonName: z.string(),
  title: z.string(),
  description: z.string(),
  objectiveLabel: z.string(),
  bannerUrl: relativeOrHttpsAssetUrlSchema,
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  claimGraceEndsAt: z.string().datetime(),
  serverNow: z.string().datetime(),
  status: z.enum(['upcoming', 'active', 'grace_period', 'ended']),
  globalProgress: z.number().int().min(0),
  targetCount: z.number().int().positive(),
  minimumContribution: z.number().int().min(0),
  hasBonusMilestones: z.boolean(),
  milestones: z.array(CommunityMilestoneSchema),
});
export type SeasonalEvent = z.infer<typeof SeasonalEventSchema>;

export const SeasonalEventResponseSchema = z.object({
  event: SeasonalEventSchema.nullable(),
});
export type SeasonalEventResponse = z.infer<typeof SeasonalEventResponseSchema>;

export const PlayerContributionResponseSchema = z.object({
  eventId: z.string(),
  contributionCount: z.number().int().min(0),
  minimumRequired: z.number().int().min(0),
  isEligible: z.boolean(),
  remainingToEligibility: z.number().int().min(0),
  lastVerifiedMatchAt: z.string().datetime().nullable(),
});
export type PlayerContributionResponse = z.infer<typeof PlayerContributionResponseSchema>;

export const ClaimMilestoneRequestSchema = z.object({
  idempotencyKey: z.string().min(8).max(128).optional(),
});
export type ClaimMilestoneRequest = z.infer<typeof ClaimMilestoneRequestSchema>;

export const RewardBoxTierSchema = z.enum(['wooden', 'stone', 'royal', 'crystal', 'olympus', 'gift']);
export type RewardBoxTier = z.infer<typeof RewardBoxTierSchema>;

export const RewardItemKindSchema = z.enum([
  'moondust',
  'sundust',
  'stardust',
  'gold',
  'pieces',
  'character',
  'emblem',
  'bundle',
]);
export type RewardItemKind = z.infer<typeof RewardItemKindSchema>;

export const RevealedRewardItemSchema = z.object({
  kind: RewardItemKindSchema,
  label: z.string(),
  amount: z.number().int().positive(),
  iconUrl: relativeOrHttpsAssetUrlSchema,
  characterId: z.string().optional(),
  accentColor: z.string().optional(),
});
export type RevealedRewardItem = z.infer<typeof RevealedRewardItemSchema>;

export const ClaimMilestoneResponseSchema = z.object({
  milestoneId: z.string(),
  status: z.enum(['claimed', 'pending_reconciliation']),
  receiptId: z.string(),
  rewardType: z.enum(['gold', 'moondust', 'myth_box', 'gems', 'bundle']),
  rewardAmount: z.number().int().positive(),
  rewardLabel: z.string(),
  claimedAt: z.string().datetime(),
  boxTier: RewardBoxTierSchema.optional(),
  rewardItems: z.array(RevealedRewardItemSchema).optional(),
});
export type ClaimMilestoneResponse = z.infer<typeof ClaimMilestoneResponseSchema>;

export const WeeklyEventSchema = z.object({
  id: z.string(),
  weekNumber: z.number().int().positive(),
  title: z.string(),
  description: z.string(),
  iconKey: z.string(),
  iconUrl: relativeOrHttpsAssetUrlSchema,
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  status: z.enum(['past', 'live', 'upcoming']),
  countdownSeconds: z.number().int().min(0).nullable(),
  homeDeepLinkPayload: z.object({
    weeklyEventId: z.string(),
    screen: z.string(),
  }),
});
export type WeeklyEvent = z.infer<typeof WeeklyEventSchema>;

export const WeeklyCalendarResponseSchema = z.object({
  seasonName: z.string(),
  serverNow: z.string().datetime(),
  weeks: z.array(WeeklyEventSchema),
});
export type WeeklyCalendarResponse = z.infer<typeof WeeklyCalendarResponseSchema>;

// --- Redeem Codes & Support & Analytics ---

export const RedeemCodeRequestSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid code characters'),
});
export type RedeemCodeRequest = z.infer<typeof RedeemCodeRequestSchema>;

export const RedeemCodeResponseSchema = z.object({
  success: z.literal(true),
  rewardLabel: z.string(),
  rewardType: z.enum(['gold', 'moondust', 'myth_box', 'gems', 'bundle']),
  rewardAmount: z.number().int().positive(),
  receiptId: z.string(),
  boxTier: RewardBoxTierSchema.optional(),
  rewardItems: z.array(RevealedRewardItemSchema).optional(),
});
export type RedeemCodeResponse = z.infer<typeof RedeemCodeResponseSchema>;

export const FeedbackCategorySchema = z.enum(['bug', 'feedback', 'localization', 'account']);
export type FeedbackCategory = z.infer<typeof FeedbackCategorySchema>;

export const FeedbackRequestSchema = z.object({
  category: FeedbackCategorySchema,
  subject: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(2000),
  clientContext: z
    .object({
      appVersion: z.string().max(32).optional(),
      platform: DevicePlatformSchema.optional(),
      locale: SupportedLocaleSchema.optional(),
    })
    .optional(),
});
export type FeedbackRequest = z.infer<typeof FeedbackRequestSchema>;

export const FeedbackResponseSchema = z.object({
  referenceCode: z.string(),
  status: z.literal('received'),
  createdAt: z.string().datetime(),
});
export type FeedbackResponse = z.infer<typeof FeedbackResponseSchema>;

export const AnalyticsEventRequestSchema = z.object({
  eventName: z.enum([
    'community_opened',
    'tab_visited',
    'announcement_opened',
    'balance_vote_submitted',
    'poll_vote_submitted',
    'creator_video_clicked',
    'creator_channel_clicked',
    'creator_filter_changed',
    'milestone_claimed',
    'weekly_home_navigated',
    'redeem_attempted',
    'feedback_submitted',
  ]),
  tab: CommunityTabSchema.optional(),
  metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});
export type AnalyticsEventRequest = z.infer<typeof AnalyticsEventRequestSchema>;
