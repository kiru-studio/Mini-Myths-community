import { z } from 'zod';

export const CommunityTabSchema = z.enum(['news', 'creators', 'events']);
export type CommunityTab = z.infer<typeof CommunityTabSchema>;

export const SupportedLocaleSchema = z.enum(['en', 'es', 'ta', 'hi', 'ar']);
export type SupportedLocale = z.infer<typeof SupportedLocaleSchema>;

export const DevicePlatformSchema = z.enum(['android', 'ios', 'editor', 'web']);
export type DevicePlatform = z.infer<typeof DevicePlatformSchema>;

export const httpsOnlyUrlSchema = z
  .string()
  .url()
  .refine((val) => {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Only HTTPS URLs are permitted');

export const relativeOrHttpsAssetUrlSchema = z
  .string()
  .min(1)
  .refine((val) => {
    if (val.startsWith('/assets/') || val.startsWith('/')) {
      return !val.startsWith('//');
    }
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }, 'Must be a root-relative path or HTTPS URL');

export const SafeAreaInsetsSchema = z.object({
  top: z.number().min(0).max(200).default(0),
  right: z.number().min(0).max(200).default(0),
  bottom: z.number().min(0).max(200).default(0),
  left: z.number().min(0).max(200).default(0),
});
export type SafeAreaInsets = z.infer<typeof SafeAreaInsetsSchema>;

export const PlayerPreferencesSchema = z.object({
  locale: SupportedLocaleSchema.default('en'),
  sfxEnabled: z.boolean().default(true),
  musicEnabled: z.boolean().default(true),
  reducedMotion: z.boolean().default(false),
  safeArea: SafeAreaInsetsSchema.default({ top: 0, right: 0, bottom: 0, left: 0 }),
});
export type PlayerPreferences = z.infer<typeof PlayerPreferencesSchema>;

export const FeatureFlagsSchema = z.object({
  balanceVotingEnabled: z.boolean(),
  pollsEnabled: z.boolean(),
  creatorsEnabled: z.boolean(),
  seasonalEventEnabled: z.boolean(),
  redeemCodesEnabled: z.boolean(),
  bugReportsEnabled: z.boolean(),
});
export type FeatureFlags = z.infer<typeof FeatureFlagsSchema>;

export const ApiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  correlationId: z.string(),
  retryable: z.boolean().default(false),
  details: z.record(z.string(), z.unknown()).optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
