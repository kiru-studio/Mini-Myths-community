import { z } from 'zod';
import {
  FeatureFlagsSchema,
  httpsOnlyUrlSchema,
  relativeOrHttpsAssetUrlSchema,
  SupportedLocaleSchema,
} from './common.js';
import { NewsCategorySchema } from './community.js';

export const StaffRoleSchema = z.enum([
  'content_editor',
  'moderator',
  'liveops_manager',
  'super_admin',
]);
export type StaffRole = z.infer<typeof StaffRoleSchema>;

export const WorkflowStateSchema = z.enum([
  'draft',
  'in_review',
  'approved',
  'scheduled',
  'published',
  'archived',
  'rolled_back',
]);
export type WorkflowState = z.infer<typeof WorkflowStateSchema>;

export const StaffLoginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  totpCode: z.string().regex(/^\d{6}$/, '6-digit MFA code required'),
});
export type StaffLoginRequest = z.infer<typeof StaffLoginRequestSchema>;

export const StaffProfileSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  displayName: z.string(),
  role: StaffRoleSchema,
  mfaVerified: z.boolean(),
});
export type StaffProfile = z.infer<typeof StaffProfileSchema>;

export const AdminAnnouncementUpsertSchema = z.object({
  id: z.string().optional(),
  slug: z.string().min(2).max(96).regex(/^[a-z0-9-]+$/),
  category: NewsCategorySchema,
  title: z.string().min(2).max(160),
  summary: z.string().min(2).max(300),
  bodyMarkdown: z.string().min(5).max(12000),
  heroImageUrl: relativeOrHttpsAssetUrlSchema,
  heroAccent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  pinned: z.boolean().default(false),
  priority: z.number().int().min(0).max(1000).default(100),
  locale: SupportedLocaleSchema.default('en'),
  translations: z
    .partialRecord(
      SupportedLocaleSchema,
      z.object({
        title: z.string().min(1).max(160),
        summary: z.string().min(1).max(300),
        bodyMarkdown: z.string().min(1).max(12000),
      })
    )
    .optional(),
  scheduledFor: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});
export type AdminAnnouncementUpsert = z.infer<typeof AdminAnnouncementUpsertSchema>;

export const AdminPollCreateSchema = z.object({
  question: z.string().min(5).max(240),
  description: z.string().max(400).nullable().optional(),
  closesAt: z.string().datetime(),
  options: z.array(z.string().min(1).max(100)).min(2).max(6),
  publishImmediately: z.boolean().default(false),
});
export type AdminPollCreate = z.infer<typeof AdminPollCreateSchema>;

export const AdminCreatorVideoUpsertSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(3).max(180),
  creatorName: z.string().min(2).max(80),
  creatorChannelUrl: httpsOnlyUrlSchema,
  videoUrl: httpsOnlyUrlSchema,
  thumbnailUrl: relativeOrHttpsAssetUrlSchema,
  durationSeconds: z.number().int().min(5).max(36000),
  language: z.string().min(2).max(40),
  category: z.enum(['Guides', 'Gameplay', 'Highlights']),
  gameVersion: z.string().min(1).max(24),
  isFeatured: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(10000).default(100),
  workflowState: WorkflowStateSchema.default('published'),
});
export type AdminCreatorVideoUpsert = z.infer<typeof AdminCreatorVideoUpsertSchema>;

export const AdminSeasonEventUpsertSchema = z.object({
  id: z.string().optional(),
  seasonCode: z.string().min(2).max(32),
  seasonName: z.string().min(2).max(80),
  title: z.string().min(3).max(140),
  description: z.string().min(5).max(400),
  objectiveLabel: z.string().min(2).max(80),
  bannerUrl: relativeOrHttpsAssetUrlSchema,
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  claimGraceEndsAt: z.string().datetime(),
  targetCount: z.number().int().positive(),
  minimumContribution: z.number().int().min(0),
  milestones: z
    .array(
      z.object({
        id: z.string().min(2).max(64),
        title: z.string().min(2).max(80),
        rewardType: z.enum(['gold', 'moondust', 'myth_box', 'gems', 'bundle']),
        rewardAmount: z.number().int().positive(),
        iconUrl: relativeOrHttpsAssetUrlSchema,
        targetCount: z.number().int().positive(),
        isBonus: z.boolean().default(false),
      })
    )
    .min(1)
    .max(8),
});
export type AdminSeasonEventUpsert = z.infer<typeof AdminSeasonEventUpsertSchema>;

export const AdminWeeklyEventUpsertSchema = z.object({
  id: z.string().optional(),
  seasonCode: z.string().min(2).max(32),
  weekNumber: z.number().int().min(1).max(20),
  title: z.string().min(2).max(100),
  description: z.string().min(4).max(400),
  iconKey: z.string().min(1).max(32),
  iconUrl: relativeOrHttpsAssetUrlSchema,
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  homeScreenKey: z.string().min(2).max(64).default('weekly_event'),
});
export type AdminWeeklyEventUpsert = z.infer<typeof AdminWeeklyEventUpsertSchema>;

export const AdminRedeemCodeCreateSchema = z.object({
  code: z.string().trim().min(4).max(32).regex(/^[A-Z0-9_-]+$/),
  rewardType: z.enum(['gold', 'moondust', 'myth_box', 'gems', 'bundle']),
  rewardAmount: z.number().int().positive().max(100000),
  rewardLabel: z.string().min(2).max(80),
  maxRedemptions: z.number().int().positive().nullable(),
  expiresAt: z.string().datetime().nullable(),
  active: z.boolean().default(true),
});
export type AdminRedeemCodeCreate = z.infer<typeof AdminRedeemCodeCreateSchema>;

export const AdminConfigUpdateSchema = z.object({
  featureFlags: FeatureFlagsSchema.partial().optional(),
  links: z
    .object({
      discordUrl: httpsOnlyUrlSchema.nullable().optional(),
      youtubeUrl: httpsOnlyUrlSchema.nullable().optional(),
      redditUrl: httpsOnlyUrlSchema.nullable().optional(),
      becomeCreatorUrl: httpsOnlyUrlSchema.nullable().optional(),
    })
    .optional(),
});
export type AdminConfigUpdate = z.infer<typeof AdminConfigUpdateSchema>;

export const AdminFeedbackStatusSchema = z.object({
  status: z.enum(['open', 'triaged', 'in_progress', 'resolved', 'dismissed']),
  staffNotes: z.string().max(1000).optional(),
});
export type AdminFeedbackStatus = z.infer<typeof AdminFeedbackStatusSchema>;

export const AdminAuditLogEntrySchema = z.object({
  id: z.string(),
  staffEmail: z.string(),
  staffRole: StaffRoleSchema,
  action: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  details: z.record(z.string(), z.unknown()),
  createdAt: z.string().datetime(),
});
export type AdminAuditLogEntry = z.infer<typeof AdminAuditLogEntrySchema>;
