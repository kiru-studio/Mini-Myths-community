import {
  BRIDGE_VERSION,
  parseUnityToWebMessage,
  parseWebToUnityMessage,
  type UnityToWebAction,
  type UnityToWebMessage,
  type WebToUnityAction,
  type WebToUnityPayloadMap,
} from '@minimyths/contracts';
import type { z } from 'zod';

declare global {
  interface Window {
    uniwebview?: {
      send?: (action: string, data?: unknown) => void;
      call?: (action: string, data?: unknown) => unknown;
      request?: (action: string, data?: unknown) => Promise<unknown>;
    };
    Unity?: {
      call?: (message: string) => void;
    };
    webkit?: {
      messageHandlers?: {
        miniMyths?: {
          postMessage: (message: string) => void;
        };
      };
    };
    __miniMythsBridgeReceive?: (raw: unknown) => { ok: boolean; error?: string };
  }
}

export type BridgeTransportKind =
  | 'uniwebview_channel'
  | 'unity_call'
  | 'webkit_handler'
  | 'standalone_web';

export type UnityEventListener = (message: UnityToWebMessage) => void;

export interface BridgeConfig {
  trustedOrigins?: string[];
  appVersion?: string;
}

function makeRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export class MiniMythsUnityBridge {
  private listeners = new Set<UnityEventListener>();
  private trustedOrigins: Set<string>;
  private attached = false;
  private boundMessageHandler: ((ev: MessageEvent) => void) | null = null;

  constructor(config: BridgeConfig = {}) {
    const origins = new Set<string>(config.trustedOrigins ?? []);
    if (typeof window !== 'undefined' && window.location?.origin) {
      origins.add(window.location.origin);
    }
    this.trustedOrigins = origins;
  }

  public detectTransport(): BridgeTransportKind {
    if (typeof window === 'undefined') return 'standalone_web';
    if (window.uniwebview && typeof window.uniwebview.send === 'function') {
      return 'uniwebview_channel';
    }
    if (window.Unity && typeof window.Unity.call === 'function') {
      return 'unity_call';
    }
    if (window.webkit?.messageHandlers?.miniMyths) {
      return 'webkit_handler';
    }
    return 'standalone_web';
  }

  public isOriginTrusted(origin: string): boolean {
    if (!origin) return false;
    return this.trustedOrigins.has(origin);
  }

  public attach(): () => void {
    if (typeof window === 'undefined' || this.attached) {
      return () => undefined;
    }

    window.__miniMythsBridgeReceive = (raw: unknown) => {
      return this.receiveRawMessage(raw);
    };

    this.boundMessageHandler = (event: MessageEvent) => {
      if (!this.isOriginTrusted(event.origin)) {
        return;
      }
      if (event.source !== window && event.source !== window.parent) {
        return;
      }
      this.receiveRawMessage(event.data);
    };

    window.addEventListener('message', this.boundMessageHandler);
    this.attached = true;

    return () => this.detach();
  }

  public detach(): void {
    if (typeof window === 'undefined' || !this.attached) return;
    if (this.boundMessageHandler) {
      window.removeEventListener('message', this.boundMessageHandler);
      this.boundMessageHandler = null;
    }
    delete window.__miniMythsBridgeReceive;
    this.attached = false;
  }

  public subscribe(listener: UnityEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public receiveRawMessage(raw: unknown): { ok: boolean; error?: string } {
    if (typeof window !== 'undefined' && window.location?.origin && !this.isOriginTrusted(window.location.origin)) {
      return { ok: false, error: 'Untrusted origin' };
    }

    try {
      const validated = parseUnityToWebMessage(raw);
      for (const listener of this.listeners) {
        listener(validated);
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid bridge message',
      };
    }
  }

  public send<A extends WebToUnityAction>(
    action: A,
    payload: z.input<(typeof WebToUnityPayloadMap)[A]>
  ): { sent: boolean; transport: BridgeTransportKind; requestId: string } {
    const requestId = makeRequestId();
    const message = parseWebToUnityMessage({
      version: BRIDGE_VERSION,
      requestId,
      action,
      payload,
    });

    const transport = this.detectTransport();
    const serialized = JSON.stringify(message);

    if (transport === 'uniwebview_channel' && window.uniwebview?.send) {
      window.uniwebview.send(message.action, message);
      return { sent: true, transport, requestId };
    }

    if (transport === 'unity_call' && window.Unity?.call) {
      window.Unity.call(serialized);
      return { sent: true, transport, requestId };
    }

    if (transport === 'webkit_handler' && window.webkit?.messageHandlers?.miniMyths) {
      window.webkit.messageHandlers.miniMyths.postMessage(serialized);
      return { sent: true, transport, requestId };
    }

    return { sent: false, transport: 'standalone_web', requestId };
  }

  public openExternal(
    url: string,
    source: 'news' | 'creator_video' | 'creator_channel' | 'social' | 'become_creator'
  ): boolean {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('Invalid external URL');
    }
    if (parsed.protocol !== 'https:') {
      throw new Error('Only HTTPS external URLs are permitted');
    }

    const res = this.send('openExternal', { url: parsed.href, source });
    if (!res.sent && typeof window !== 'undefined') {
      window.open(parsed.href, '_blank', 'noopener,noreferrer');
      return true;
    }
    return res.sent;
  }
}

export type { UnityToWebAction, UnityToWebMessage, WebToUnityAction };
export const unityBridge = new MiniMythsUnityBridge();
