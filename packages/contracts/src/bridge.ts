import { z } from 'zod';
import {
  CommunityTabSchema,
  DevicePlatformSchema,
  httpsOnlyUrlSchema,
  PlayerPreferencesSchema,
  SupportedLocaleSchema,
} from './common.js';

export const BRIDGE_VERSION = 1 as const;

export const UnityToWebPayloadMap = {
  initializeSession: z.object({
    grant: z.string().min(16).max(512),
    platform: DevicePlatformSchema,
    appVersion: z.string().min(1).max(32),
    initialTab: CommunityTabSchema.optional(),
    preferences: PlayerPreferencesSchema.optional(),
  }),
  updatePlayerContext: z.object({
    playerTag: z.string().min(2).max(32),
    displayName: z.string().min(1).max(40),
    trophies: z.number().int().min(0).optional(),
    locale: SupportedLocaleSchema.optional(),
  }),
  updatePreferences: PlayerPreferencesSchema.partial(),
  inventoryUpdated: z.object({
    receiptId: z.string().min(1).max(128),
    rewardType: z.string().min(1).max(64),
    rewardAmount: z.number().int().positive(),
  }),
  eventUpdated: z.object({
    eventId: z.string().min(1).max(128),
    contributionDelta: z.number().int().min(0).optional(),
  }),
  appPaused: z.object({
    timestampMs: z.number().int().nonnegative(),
  }),
  appResumed: z.object({
    timestampMs: z.number().int().nonnegative(),
  }),
  sessionInvalidated: z.object({
    reason: z.enum(['account_switched', 'logged_out', 'token_revoked', 'expired']),
  }),
  androidBackPressed: z.object({
    timestampMs: z.number().int().nonnegative(),
  }),
} as const;

export type UnityToWebAction = keyof typeof UnityToWebPayloadMap;

export const WebToUnityPayloadMap = {
  ready: z.object({
    appVersion: z.string().min(1).max(32),
    capabilities: z.array(z.string()).default([]),
  }),
  closeCommunity: z.object({
    reason: z.enum(['user_button', 'android_back', 'session_terminated']).default('user_button'),
  }),
  navigateHomeEvent: z.object({
    weeklyEventId: z.string().min(1).max(128),
    screen: z.string().min(1).max(64).default('weekly_event'),
  }),
  openExternal: z.object({
    url: httpsOnlyUrlSchema,
    source: z.enum(['news', 'creator_video', 'creator_channel', 'social', 'become_creator']),
  }),
  presentReward: z.object({
    receiptId: z.string().min(8).max(128),
    milestoneId: z.string().min(1).max(128).optional(),
    rewardType: z.enum(['gold', 'moondust', 'myth_box', 'gems', 'bundle']),
    rewardAmount: z.number().int().positive(),
    rewardLabel: z.string().min(1).max(100),
  }),
  playUiSound: z.object({
    soundKey: z.enum([
      'tab_switch',
      'button_press',
      'modal_open',
      'modal_close',
      'vote_select',
      'vote_submit',
      'reward_claim',
      'error_buzz',
      'success_chime',
    ]),
  }),
  notificationStateChanged: z.object({
    totalUnread: z.number().int().min(0),
    hasActionRequired: z.boolean(),
    tabs: z.object({
      news: z.number().int().min(0),
      creators: z.number().int().min(0),
      events: z.number().int().min(0),
    }),
  }),
  refreshSession: z.object({
    reason: z.enum(['expired', 'unauthorized', 'manual_retry']),
  }),
} as const;

export type WebToUnityAction = keyof typeof WebToUnityPayloadMap;

export const UnityToWebMessageSchema = z.discriminatedUnion('action', [
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('initializeSession'),
    payload: UnityToWebPayloadMap.initializeSession,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('updatePlayerContext'),
    payload: UnityToWebPayloadMap.updatePlayerContext,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('updatePreferences'),
    payload: UnityToWebPayloadMap.updatePreferences,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('inventoryUpdated'),
    payload: UnityToWebPayloadMap.inventoryUpdated,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('eventUpdated'),
    payload: UnityToWebPayloadMap.eventUpdated,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('appPaused'),
    payload: UnityToWebPayloadMap.appPaused,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('appResumed'),
    payload: UnityToWebPayloadMap.appResumed,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('sessionInvalidated'),
    payload: UnityToWebPayloadMap.sessionInvalidated,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('androidBackPressed'),
    payload: UnityToWebPayloadMap.androidBackPressed,
  }),
]);

export type UnityToWebMessage = z.infer<typeof UnityToWebMessageSchema>;

export const WebToUnityMessageSchema = z.discriminatedUnion('action', [
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('ready'),
    payload: WebToUnityPayloadMap.ready,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('closeCommunity'),
    payload: WebToUnityPayloadMap.closeCommunity,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('navigateHomeEvent'),
    payload: WebToUnityPayloadMap.navigateHomeEvent,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('openExternal'),
    payload: WebToUnityPayloadMap.openExternal,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('presentReward'),
    payload: WebToUnityPayloadMap.presentReward,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('playUiSound'),
    payload: WebToUnityPayloadMap.playUiSound,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('notificationStateChanged'),
    payload: WebToUnityPayloadMap.notificationStateChanged,
  }),
  z.object({
    version: z.literal(BRIDGE_VERSION),
    requestId: z.string().min(1).max(128),
    action: z.literal('refreshSession'),
    payload: WebToUnityPayloadMap.refreshSession,
  }),
]);

export type WebToUnityMessage = z.infer<typeof WebToUnityMessageSchema>;

export function parseUnityToWebMessage(raw: unknown): UnityToWebMessage {
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  return UnityToWebMessageSchema.parse(parsed);
}

export function parseWebToUnityMessage(raw: unknown): WebToUnityMessage {
  const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
  return WebToUnityMessageSchema.parse(parsed);
}
