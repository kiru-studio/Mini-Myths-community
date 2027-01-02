import type { CommunityTab, WeeklyEvent } from '@minimyths/contracts';
import {
  applyDocumentDirection,
  ensureLocaleLoaded,
  initCommunityI18n,
  useTranslation,
} from '@minimyths/localization';
import {
  BrandShieldIcon,
  GameButton,
  GameModal,
  GamePanel,
  sfxPlayer,
  TabCreatorsIcon,
  TabEventsIcon,
  TabNewsIcon,
} from '@minimyths/ui';
import { unityBridge } from '@minimyths/unity-bridge';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { RewardOpeningPayload } from './components/FullScreenRewardOpening.js';
import { apiClient, communityHooks, ToastContext } from './context/CommunityContext.js';
import { CommunityNavigationContext, type ScreenEntry } from './context/NavigationContext.js';
import { NewsTab } from './tabs/NewsTab.js';

const COMMUNITY_SECTIONS: CommunityTab[] = ['news', 'creators', 'events'];

// Short acceleration followed by a longer, controlled deceleration. Unlike an
// ease-out-only curve this starts at zero velocity, even for distant sections.
function sectionScrollEase(t: number): number {
  const acceleration = 0.24;
  return t < acceleration
    ? (t * t) / acceleration
    : 1 - ((1 - t) * (1 - t)) / (1 - acceleration);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isSameTopScreen(a: ScreenEntry, b: ScreenEntry): boolean {
  if (a.id !== b.id) return false;
  if (a.id === 'article' && b.id === 'article') return a.articleId === b.articleId;
  if (a.id === 'weekly_event' && b.id === 'weekly_event') return a.week.id === b.week.id;
  if (a.id === 'character_picker' && b.id === 'character_picker') return a.mode === b.mode;
  return true;
}

const CreatorsTab = lazy(() =>
  import('./tabs/CreatorsTab.js').then((m) => ({ default: m.CreatorsTab }))
);
const EventsTab = lazy(() =>
  import('./tabs/EventsTab.js').then((m) => ({ default: m.EventsTab }))
);
const SecondaryScreenHost = lazy(() => import('./components/SecondaryScreenHost.js'));

export function App() {
  const { t, i18n } = useTranslation();

  const [i18nReady, setI18nReady] = useState(false);
  const [activeTab, setActiveTab] = useState<CommunityTab>('news');
  const [locale, setLocale] = useState<string>('en');
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);
  const [appPaused, setAppPaused] = useState<boolean>(false);
  const [offline, setOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [closeFallbackOpen, setCloseFallbackOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'info' | 'success' | 'error' } | null>(
    null
  );
  const [screenStack, setScreenStack] = useState<ScreenEntry[]>([]);
  const [rewardOpening, setRewardOpening] = useState<{
    payload: RewardOpeningPayload;
    savedWindowY: number;
  } | null>(null);

  const headerRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const activeSection = useRef<CommunityTab>('news');
  const navigationFrame = useRef<number | null>(null);
  const targetSection = useRef<CommunityTab | null>(null);
  const lastWrittenScroll = useRef<number | null>(null);
  const pendingInitialTab = useRef<CommunityTab | null>(null);
  const syncFrame = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);
  const devAutoAuthAttempted = useRef(false);

  const screenStackRef = useRef<ScreenEntry[]>([]);
  screenStackRef.current = screenStack;
  const rewardOpeningRef = useRef<{ payload: RewardOpeningPayload; savedWindowY: number } | null>(
    null
  );
  rewardOpeningRef.current = rewardOpening;
  const pendingRestoreY = useRef<number | null>(null);
  const ignorePopstateCount = useRef(0);

  const showToast = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const bootstrapQuery = communityHooks.useBootstrapQuery(locale);
  const notificationsQuery = communityHooks.useNotificationsQuery();
  const exchangeMutation = communityHooks.useExchangeSessionMutation();
  const analyticsMutation = communityHooks.useAnalyticsEventMutation();

  // Initialize i18n cleanly
  useEffect(() => {
    void initCommunityI18n('en').then(() => {
      setI18nReady(true);
    });
  }, []);

  // Preload secondary tab modules after idle frame for near-instant first switch
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void import('./tabs/CreatorsTab.js');
      void import('./tabs/EventsTab.js');
      void import('./components/SecondaryScreenHost.js');
    }, 550);
    return () => window.clearTimeout(timer);
  }, []);

  // Suspend SFX playback when app is paused or backgrounded
  useEffect(() => {
    const syncVisibility = () => {
      sfxPlayer.setSuspended(appPaused || document.hidden);
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, [appPaused]);

  // Online / offline detection
  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Dev/staging browser preview auto-session exchange when not inside Unity
  useEffect(() => {
    if (devAutoAuthAttempted.current) return;
    if (bootstrapQuery.isLoading || !bootstrapQuery.data) return;
    if (bootstrapQuery.data.authenticated) return;
    if (unityBridge.detectTransport() !== 'standalone_web') return;

    devAutoAuthAttempted.current = true;
    void (async () => {
      try {
        const res = await fetch('/api/v1/dev/issue-grant', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ locale }),
        });
        if (!res.ok) return;
        const { grant } = (await res.json()) as { grant: string };
        await exchangeMutation.mutateAsync({
          grant,
          platform: 'web',
          appVersion: '1.0.0',
          locale: locale as 'en',
        });
      } catch {
        // Production disables /v1/dev/issue-grant cleanly
      }
    })();
  }, [bootstrapQuery.isLoading, bootstrapQuery.data, exchangeMutation, locale]);

  // Apply safe-area insets & audio preferences & locale from Unity or Bootstrap
  const bridgePrefsApplied = useRef(false);
  const bootstrapPrefsApplied = useRef(false);

  const applyPreferences = useCallback(
    (prefs: {
      locale?: string | undefined;
      sfxEnabled?: boolean | undefined;
      reducedMotion?: boolean | undefined;
      safeArea?: { top: number; right: number; bottom: number; left: number } | undefined;
    }) => {
      if (prefs.locale) {
        applyDocumentDirection(prefs.locale);
        setLocale(prefs.locale);
        void ensureLocaleLoaded(prefs.locale).then((loc) =>
          i18n.changeLanguage(loc).then(() => applyDocumentDirection(loc))
        );
      }
      if (typeof prefs.sfxEnabled === 'boolean') {
        sfxPlayer.setEnabled(prefs.sfxEnabled);
      }
      if (typeof prefs.reducedMotion === 'boolean') {
        setReducedMotion(prefs.reducedMotion);
        document.documentElement.classList.toggle('mm-reduced-motion', prefs.reducedMotion);
      }
      if (prefs.safeArea) {
        const root = document.documentElement.style;
        root.setProperty('--mm-safe-top', `${prefs.safeArea.top}px`);
        root.setProperty('--mm-safe-right', `${prefs.safeArea.right}px`);
        root.setProperty('--mm-safe-bottom', `${prefs.safeArea.bottom}px`);
        root.setProperty('--mm-safe-left', `${prefs.safeArea.left}px`);
      }
    },
    [i18n]
  );

  // Inherit native player preferences from bootstrap when session starts with server-side game locale
  useEffect(() => {
    if (bootstrapPrefsApplied.current || bridgePrefsApplied.current) return;
    const prefs = bootstrapQuery.data?.player?.preferences;
    if (!prefs) return;
    bootstrapPrefsApplied.current = true;
    applyPreferences(prefs);
  }, [bootstrapQuery.data?.player?.preferences, applyPreferences]);

  // Sync notifications summary to Unity Home indicator
  const resolvedNotifications = notificationsQuery.data ?? bootstrapQuery.data?.notifications;
  useEffect(() => {
    if (!resolvedNotifications) return;
    unityBridge.send('notificationStateChanged', {
      totalUnread: resolvedNotifications.totalUnread,
      hasActionRequired: resolvedNotifications.hasActionRequired,
      tabs: {
        news: resolvedNotifications.tabs.news.unreadCount,
        creators: resolvedNotifications.tabs.creators.unreadCount,
        events: resolvedNotifications.tabs.events.unreadCount,
      },
    });
  }, [resolvedNotifications]);

  // Full-screen stack & reward celebration navigation with scroll & history synchronization
  const pushScreen = useCallback((entry: ScreenEntry) => {
    const stack = screenStackRef.current;
    const top = stack.length > 0 ? stack[stack.length - 1] : null;
    if (top && isSameTopScreen(top, entry)) return;

    const rootSavedY = stack.length > 0 ? stack[0]!.savedWindowY : window.scrollY;
    const normalized: ScreenEntry = { ...entry, savedWindowY: rootSavedY };
    const next = [...stack, normalized];
    screenStackRef.current = next;
    setScreenStack(next);

    try {
      window.history.pushState({ mmOverlay: true }, '');
    } catch {
      // Safe fallback when history push is restricted
    }
  }, []);

  const popScreen = useCallback(() => {
    const stack = screenStackRef.current;
    if (stack.length === 0) return;

    const popped = stack[stack.length - 1]!;
    const next = stack.slice(0, -1);
    screenStackRef.current = next;
    if (next.length === 0 && !rewardOpeningRef.current) {
      pendingRestoreY.current = popped.savedWindowY;
    }
    setScreenStack(next);

    try {
      const state = window.history.state as { mmOverlay?: boolean } | null;
      if (state?.mmOverlay) {
        ignorePopstateCount.current += 1;
        window.history.back();
      }
    } catch {
      // Ignore history sync restriction
    }
  }, []);

  const updateTopScreen = useCallback((updater: (prev: ScreenEntry) => ScreenEntry) => {
    setScreenStack((prev) => {
      if (prev.length === 0) return prev;
      const top = prev[prev.length - 1]!;
      return [...prev.slice(0, -1), updater(top)];
    });
  }, []);

  const openRewardOpening = useCallback((payload: RewardOpeningPayload) => {
    if (rewardOpeningRef.current?.payload.receiptId === payload.receiptId) return;
    const savedWindowY =
      screenStackRef.current.length > 0 ? screenStackRef.current[0]!.savedWindowY : window.scrollY;
    const next = { payload, savedWindowY };
    rewardOpeningRef.current = next;
    setRewardOpening(next);

    try {
      window.history.pushState({ mmOverlay: true }, '');
    } catch {
      // Ignore history restriction
    }
  }, []);

  const closeReward = useCallback(() => {
    const cur = rewardOpeningRef.current;
    if (!cur) return;
    rewardOpeningRef.current = null;
    if (screenStackRef.current.length === 0) {
      pendingRestoreY.current = cur.savedWindowY;
    }
    setRewardOpening(null);

    try {
      const state = window.history.state as { mmOverlay?: boolean } | null;
      if (state?.mmOverlay) {
        ignorePopstateCount.current += 1;
        window.history.back();
      }
    } catch {
      // Ignore history sync restriction
    }
  }, []);

  // Browser back button pops reward stage or top secondary screen before leaving page
  useEffect(() => {
    const onPopState = () => {
      if (ignorePopstateCount.current > 0) {
        ignorePopstateCount.current -= 1;
        return;
      }
      if (rewardOpeningRef.current !== null) {
        const cur = rewardOpeningRef.current;
        rewardOpeningRef.current = null;
        if (screenStackRef.current.length === 0) {
          pendingRestoreY.current = cur.savedWindowY;
        }
        setRewardOpening(null);
        return;
      }
      if (screenStackRef.current.length > 0) {
        const stack = screenStackRef.current;
        const popped = stack[stack.length - 1]!;
        const next = stack.slice(0, -1);
        screenStackRef.current = next;
        if (next.length === 0) {
          pendingRestoreY.current = popped.savedWindowY;
        }
        setScreenStack(next);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const hasFullscreenOverlay = screenStack.length > 0 || rewardOpening !== null;

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('mm-has-fullscreen-overlay', hasFullscreenOverlay);
    if (!hasFullscreenOverlay && pendingRestoreY.current !== null) {
      const y = pendingRestoreY.current;
      pendingRestoreY.current = null;
      window.scrollTo(0, y);
      requestAnimationFrame(() => {
        if (Math.abs(window.scrollY - y) > 1) {
          window.scrollTo(0, y);
        }
      });
    }
  }, [hasFullscreenOverlay]);

  // The document is the only primary scroller. All section anchors remain mounted.
  const getSection = useCallback(
    (tab: CommunityTab) => document.getElementById(`community-section-${tab}`),
    []
  );
  const headerOffset = useCallback(
    () => (headerRef.current?.getBoundingClientRect().height ?? 0) + 10,
    []
  );
  const destination = useCallback(
    (tab: CommunityTab) => {
      const section = getSection(tab);
      if (!section) return null;
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      return Math.max(
        0,
        Math.min(max, window.scrollY + section.getBoundingClientRect().top - headerOffset())
      );
    },
    [getSection, headerOffset]
  );

  const selectSection = useCallback((tab: CommunityTab) => {
    if (activeSection.current === tab) return;
    activeSection.current = tab;
    setActiveTab(tab);
  }, []);

  // Scroll-linked environment cross-fade and restrained GPU parallax (zero React re-renders per frame)
  const syncEnvironmentBackdrop = useCallback(() => {
    const backdrop = backdropRef.current;
    if (!backdrop) return;

    const creatorsEl = getSection('creators');
    const eventsEl = getSection('events');
    const vh = Math.max(320, window.innerHeight);

    const cTop = creatorsEl ? creatorsEl.getBoundingClientRect().top : vh * 2;
    const eTop = eventsEl ? eventsEl.getBoundingClientRect().top : vh * 3;

    const tAgora = clamp((vh * 0.78 - cTop) / (vh * 0.54), 0, 1);
    const tArena = clamp((vh * 0.78 - eTop) / (vh * 0.54), 0, 1);

    const wArena = tArena;
    const wAgora = tAgora * (1 - tArena);
    const wArchives = 1 - tAgora;

    backdrop.style.setProperty('--mm-w-news', wArchives.toFixed(3));
    backdrop.style.setProperty('--mm-w-creators', wAgora.toFixed(3));
    backdrop.style.setProperty('--mm-w-events', wArena.toFixed(3));

    const motionOff =
      reducedMotion ||
      document.documentElement.classList.contains('mm-reduced-motion') ||
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (motionOff) {
      backdrop.style.setProperty('--mm-par-news', '0px');
      backdrop.style.setProperty('--mm-par-creators', '0px');
      backdrop.style.setProperty('--mm-par-events', '0px');
      return;
    }

    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
    const p = clamp(window.scrollY / maxScroll, 0, 1);
    backdrop.style.setProperty('--mm-par-news', `${(-p * 22).toFixed(1)}px`);
    backdrop.style.setProperty('--mm-par-creators', `${((0.46 - p) * 20).toFixed(1)}px`);
    backdrop.style.setProperty('--mm-par-events', `${((0.92 - p) * 20).toFixed(1)}px`);
  }, [getSection, reducedMotion]);

  const syncActiveTab = useCallback(() => {
    syncEnvironmentBackdrop();
    if (targetSection.current) return;
    // Switch when the next section has a meaningful foothold below the header.
    // A small dead band prevents oscillation when resting near the boundary.
    const visibleHeight = Math.max(0, window.innerHeight - headerOffset());
    const line = headerOffset() + Math.min(72, Math.max(32, visibleHeight * 0.08));
    const previous = COMMUNITY_SECTIONS.indexOf(activeSection.current);
    let next: CommunityTab = 'news';
    for (const [index, tab] of COMMUNITY_SECTIONS.entries()) {
      const section = getSection(tab);
      const threshold = line + (index <= previous ? 9 : -9);
      if (section && section.getBoundingClientRect().top <= threshold) next = tab;
    }
    const last = getSection('events');
    if (
      last &&
      window.scrollY > 0 &&
      window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2 &&
      last.getBoundingClientRect().top < window.innerHeight
    ) {
      next = 'events';
    }
    selectSection(next);
  }, [getSection, headerOffset, selectSection, syncEnvironmentBackdrop]);

  const cancelNavigation = useCallback(() => {
    if (navigationFrame.current !== null) cancelAnimationFrame(navigationFrame.current);
    navigationFrame.current = null;
    targetSection.current = null;
    lastWrittenScroll.current = null;
    document.documentElement.classList.remove('mm-scroll-navigating');
  }, []);

  const scrollToSection = useCallback(
    (tab: CommunityTab, immediate = false) => {
      cancelNavigation();
      const initial = destination(tab);
      if (initial === null) {
        pendingInitialTab.current = tab;
        return;
      }
      pendingInitialTab.current = null;
      targetSection.current = tab;
      selectSection(tab);
      const start = window.scrollY;
      const distance = Math.abs(initial - start);
      const motionDisabled =
        immediate ||
        document.documentElement.classList.contains('mm-reduced-motion') ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (motionDisabled || distance < 2) {
        if (Math.abs(window.scrollY - initial) >= 1) window.scrollTo(0, initial);
        cancelNavigation();
        syncActiveTab();
        return;
      }
      const screens = distance / Math.max(1, window.innerHeight - headerOffset());
      const duration = Math.min(720, Math.max(250, 220 + 170 * Math.sqrt(screens)));
      let lastEase = 0;
      const started = performance.now();
      lastWrittenScroll.current = start;
      document.documentElement.classList.add('mm-scroll-navigating');
      const step = (now: number) => {
        // A browser or assistive/programmatic scroll can arrive before its scroll event.
        // Never overwrite a scroll position that this animation did not write.
        if (
          lastWrittenScroll.current !== null &&
          Math.abs(window.scrollY - lastWrittenScroll.current) > 2
        ) {
          cancelNavigation();
          syncActiveTab();
          return;
        }
        const end = destination(tab);
        if (end === null) {
          cancelNavigation();
          return;
        }
        const progress = Math.min(1, (now - started) / duration);
        const eased = sectionScrollEase(progress);
        // Apply the remaining fraction to the live destination. Late image/layout
        // changes are absorbed progressively rather than introducing a large jump.
        const fraction = Math.min(1, (eased - lastEase) / Math.max(0.000001, 1 - lastEase));
        const current = window.scrollY;
        window.scrollTo(0, current + (end - current) * fraction);
        syncEnvironmentBackdrop();
        lastEase = eased;
        lastWrittenScroll.current = window.scrollY;
        if (progress < 1 && Math.abs(window.scrollY - end) > 1) {
          navigationFrame.current = requestAnimationFrame(step);
        } else {
          window.scrollTo(0, end);
          cancelNavigation();
          syncActiveTab();
        }
      };
      navigationFrame.current = requestAnimationFrame(step);
    },
    [cancelNavigation, destination, headerOffset, selectSection, syncActiveTab, syncEnvironmentBackdrop]
  );

  const hasSections = i18nReady && !(bootstrapQuery.isError && !bootstrapQuery.data);

  useEffect(() => {
    if (!hasSections) return;
    const scheduleSync = () => {
      if (syncFrame.current !== null) return;
      syncFrame.current = requestAnimationFrame(() => {
        syncFrame.current = null;
        syncActiveTab();
      });
    };
    const interrupt = () => {
      if (targetSection.current === null) return;
      cancelNavigation();
      scheduleSync();
    };
    const onKey = (event: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
        interrupt();
      }
    };
    const onScroll = () => {
      if (
        targetSection.current &&
        lastWrittenScroll.current !== null &&
        Math.abs(window.scrollY - lastWrittenScroll.current) > 2
      ) {
        cancelNavigation();
      }
      scheduleSync();
    };
    const resize = () => {
      document.documentElement.style.setProperty(
        '--mm-community-header-offset',
        `${headerOffset()}px`
      );
      scheduleSync();
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    if (headerRef.current) observer?.observe(headerRef.current);
    for (const tab of COMMUNITY_SECTIONS) {
      const section = getSection(tab);
      if (section) observer?.observe(section);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointerdown', interrupt, { passive: true });
    window.addEventListener('touchstart', interrupt, { passive: true });
    window.addEventListener('wheel', interrupt, { passive: true });
    window.addEventListener('keydown', onKey);
    if (pendingInitialTab.current) scrollToSection(pendingInitialTab.current, true);
    resize();
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', interrupt);
      window.removeEventListener('touchstart', interrupt);
      window.removeEventListener('wheel', interrupt);
      window.removeEventListener('keydown', onKey);
      cancelNavigation();
      if (syncFrame.current !== null) cancelAnimationFrame(syncFrame.current);
      syncFrame.current = null;
      document.documentElement.style.removeProperty('--mm-community-header-offset');
    };
  }, [
    hasSections,
    cancelNavigation,
    destination,
    getSection,
    headerOffset,
    scrollToSection,
    syncActiveTab,
  ]);

  // Visibility-once entrance reveal observer (prevents reverse-scroll disappearance/flicker)
  useEffect(() => {
    if (!hasSections) return;
    const mainEl = document.querySelector('.mm-main');
    if (!mainEl) return;

    const motionOff =
      reducedMotion ||
      document.documentElement.classList.contains('mm-reduced-motion') ||
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const revealAll = () => {
      mainEl.querySelectorAll('.mm-reveal-block').forEach((el) => {
        el.classList.add('is-revealed');
      });
    };

    if (motionOff || typeof IntersectionObserver === 'undefined') {
      revealAll();
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -20px 0px' }
    );

    const observeBlocks = () => {
      const fold = window.innerHeight * 0.96;
      mainEl.querySelectorAll('.mm-reveal-block:not(.is-revealed)').forEach((el) => {
        if (el.getBoundingClientRect().top <= fold) {
          el.classList.add('is-revealed');
        } else {
          io.observe(el);
        }
      });
    };

    observeBlocks();
    const mo = new MutationObserver(observeBlocks);
    mo.observe(mainEl, { childList: true, subtree: true });

    return () => {
      mo.disconnect();
      io.disconnect();
    };
  }, [hasSections, reducedMotion]);

  const handleCloseCommunity = useCallback(() => {
    const sent = unityBridge.send('closeCommunity', { reason: 'user_button' });
    if (!sent.sent) {
      setCloseFallbackOpen(true);
    }
  }, []);

  const handleGoToHomeEvent = useCallback(
    (week: WeeklyEvent) => {
      const sent = unityBridge.send('navigateHomeEvent', week.homeDeepLinkPayload);
      if (!sent.sent) {
        showToast(t('events.homeFallbackBody'), 'info');
      }
    },
    [showToast, t]
  );

  // Attach UniWebView 6 Bridge lifecycle listeners once on mount via stable ref handlers
  const bridgeHandlersRef = useRef({
    applyPreferences,
    bootstrapRefetch: () => bootstrapQuery.refetch(),
    closeReward,
    exchangeMutateAsync: exchangeMutation.mutateAsync,
    popScreen,
    scrollToSection,
  });
  bridgeHandlersRef.current = {
    applyPreferences,
    bootstrapRefetch: () => bootstrapQuery.refetch(),
    closeReward,
    exchangeMutateAsync: exchangeMutation.mutateAsync,
    popScreen,
    scrollToSection,
  };

  useEffect(() => {
    const detach = unityBridge.attach();
    unityBridge.send('ready', {
      appVersion: '1.0.0',
      capabilities: ['uniwebview_channel', 'safe_area', 'android_back'],
    });

    const unsub = unityBridge.subscribe((msg) => {
      const h = bridgeHandlersRef.current;
      switch (msg.action) {
        case 'initializeSession': {
          if (msg.payload.initialTab) h.scrollToSection(msg.payload.initialTab, true);
          if (msg.payload.preferences) {
            bridgePrefsApplied.current = true;
            h.applyPreferences(msg.payload.preferences);
          }
          void h.exchangeMutateAsync({
            grant: msg.payload.grant,
            platform: msg.payload.platform,
            appVersion: msg.payload.appVersion,
            locale: msg.payload.preferences?.locale,
          });
          break;
        }
        case 'updatePreferences':
          bridgePrefsApplied.current = true;
          h.applyPreferences(msg.payload);
          break;
        case 'updatePlayerContext':
          if (msg.payload.locale) {
            bridgePrefsApplied.current = true;
            h.applyPreferences({ locale: msg.payload.locale });
          }
          void h.bootstrapRefetch();
          break;
        case 'inventoryUpdated':
        case 'eventUpdated':
          void h.bootstrapRefetch();
          break;
        case 'appPaused':
          setAppPaused(true);
          break;
        case 'appResumed':
          setAppPaused(false);
          void h.bootstrapRefetch();
          break;
        case 'sessionInvalidated':
          apiClient.setCsrfToken(null);
          void h.bootstrapRefetch();
          break;
        case 'androidBackPressed': {
          const modals = document.querySelectorAll<HTMLButtonElement>('.mm-modal-head button');
          const topModalClose = modals.length > 0 ? modals[modals.length - 1] : null;
          if (topModalClose) {
            topModalClose.click();
          } else if (rewardOpeningRef.current !== null) {
            h.closeReward();
          } else if (screenStackRef.current.length > 0) {
            h.popScreen();
          } else {
            unityBridge.send('closeCommunity', { reason: 'android_back' });
          }
          break;
        }
      }
    });

    return () => {
      unsub();
      detach();
    };
  }, []);

  const handleSwitchTab = (next: CommunityTab) => {
    void sfxPlayer.preload();
    sfxPlayer.play('tab_switch');
    analyticsMutation.mutate({ eventName: 'tab_visited', tab: next });
    scrollToSection(next);
  };

  const navValue = useMemo(
    () => ({
      openNewsArchive: () =>
        pushScreen({ id: 'news_archive', scrollTop: 0, savedWindowY: window.scrollY }),
      openArticle: (articleId: string) =>
        pushScreen({ id: 'article', articleId, savedWindowY: window.scrollY }),
      openBalanceReports: (monthKey: string | null = null) =>
        pushScreen({ id: 'balance_reports', monthKey, savedWindowY: window.scrollY }),
      openPollArchive: () => pushScreen({ id: 'poll_archive', savedWindowY: window.scrollY }),
      openWeeklyEvent: (week: WeeklyEvent) =>
        pushScreen({ id: 'weekly_event', week, savedWindowY: window.scrollY }),
      openCharacterPicker: (params: {
        mode: 'buff' | 'nerf';
        initialCharId: string;
        oppositeCharId: string;
        onConfirm: (characterId: string) => void;
      }) =>
        pushScreen({
          id: 'character_picker',
          mode: params.mode,
          initialCharId: params.initialCharId,
          oppositeCharId: params.oppositeCharId,
          onConfirm: params.onConfirm,
          savedWindowY: window.scrollY,
        }),
      openRewardOpening,
      jumpToSection: (tab: CommunityTab) => {
        screenStackRef.current = [];
        pendingRestoreY.current = null;
        setScreenStack([]);
        requestAnimationFrame(() => scrollToSection(tab));
      },
    }),
    [openRewardOpening, pushScreen, scrollToSection]
  );

  if (!i18nReady) {
    return null;
  }

  const data = bootstrapQuery.data;
  const featureFlags = data?.featureFlags ?? {
    balanceVotingEnabled: true,
    pollsEnabled: true,
    creatorsEnabled: true,
    seasonalEventEnabled: true,
    redeemCodesEnabled: true,
    bugReportsEnabled: true,
  };
  const links = data?.links ?? {
    discordUrl: null,
    youtubeUrl: null,
    redditUrl: null,
    becomeCreatorUrl: null,
  };
  const notif = resolvedNotifications;
  const activeIdx = Math.max(0, COMMUNITY_SECTIONS.indexOf(activeTab));

  return (
    <ToastContext.Provider value={{ showToast }}>
      <CommunityNavigationContext.Provider value={navValue}>
        <div className="mm-shell" data-env={activeTab}>
          {/* Three Cross-Fading Atmospheric World Layers + Subdued Mythological Texture */}
          <div className="mm-env-backdrop" ref={backdropRef} aria-hidden="true">
            <div className="mm-env-layer mm-env-layer--news">
              <picture>
                <source srcSet="/assets/env_bg_archives.avif?v=20270101a" type="image/avif" />
                <source srcSet="/assets/env_bg_archives.webp?v=20270101a" type="image/webp" />
                <img src="/assets/env_bg_archives.png?v=20270101a" alt="" decoding="async" />
              </picture>
            </div>
            <div className="mm-env-layer mm-env-layer--creators">
              <picture>
                <source srcSet="/assets/env_bg_agora.avif?v=20270101a" type="image/avif" />
                <source srcSet="/assets/env_bg_agora.webp?v=20270101a" type="image/webp" />
                <img src="/assets/env_bg_agora.png?v=20270101a" alt="" decoding="async" />
              </picture>
            </div>
            <div className="mm-env-layer mm-env-layer--events">
              <picture>
                <source srcSet="/assets/env_bg_arena.avif?v=20270101a" type="image/avif" />
                <source srcSet="/assets/env_bg_arena.webp?v=20270101a" type="image/webp" />
                <img src="/assets/env_bg_arena.png?v=20270101a" alt="" decoding="async" />
              </picture>
            </div>
            <div className="mm-env-laurel" />
          </div>

          {offline && (
            <div className="mm-banner-offline" role="status">
              <span>{t('header.offlineBanner')}</span>
              <GameButton variant="gold" size="sm" onClick={() => void bootstrapQuery.refetch()}>
                {t('header.retry')}
              </GameButton>
            </div>
          )}

          <header
            className="mm-header"
            data-env={activeTab}
            ref={headerRef}
            aria-hidden={hasFullscreenOverlay || undefined}
          >
            <div className="mm-header-top">
              <div className="mm-brand-lockup">
                <BrandShieldIcon className="mm-brand-emblem" />
                <h1 className="mm-display mm-header-title">{t('header.title')}</h1>
              </div>

              <GameButton
                variant="red"
                size="icon"
                soundKey="modal_close"
                data-testid="close-community-btn"
                aria-label={t('header.closeLabel')}
                onClick={handleCloseCommunity}
              >
                <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M3 3l10 10M13 3L3 13"
                    stroke="#fff"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </svg>
              </GameButton>
            </div>

            <nav
              className="mm-tabs"
              role="tablist"
              aria-label="Community navigation"
              data-active-tab={activeTab}
            >
              <span
                className="mm-tabs-slider"
                aria-hidden="true"
                style={{
                  transform: `translate3d(calc(${activeIdx} * var(--mm-dir-sign, 1) * (100% + 7px)), 0, 0)`,
                }}
              />
              {COMMUNITY_SECTIONS.map((tab) => {
                const active = activeTab === tab;
                const badgeCount =
                  tab === 'news'
                    ? (notif?.tabs.news.unreadCount ?? 0)
                    : tab === 'creators'
                      ? (notif?.tabs.creators.unreadCount ?? 0)
                      : (notif?.tabs.events.unreadCount ?? 0);

                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    data-testid={`tab-${tab}`}
                    aria-selected={active}
                    aria-controls={`community-section-${tab}`}
                    id={`community-tab-${tab}`}
                    className={`mm-tab ${active ? 'is-active' : ''}`}
                    onClick={() => handleSwitchTab(tab)}
                  >
                    {tab === 'news' && <TabNewsIcon active={active} />}
                    {tab === 'creators' && <TabCreatorsIcon active={active} />}
                    {tab === 'events' && <TabEventsIcon active={active} />}
                    <span>{t(`tabs.${tab}`)}</span>
                    {badgeCount > 0 && (
                      <span
                        className="mm-tab-dot"
                        data-testid={`badge-${tab}`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </header>

          <main
            className="mm-main mm-continuous-main"
            tabIndex={-1}
            aria-hidden={hasFullscreenOverlay || undefined}
          >
            {bootstrapQuery.isError && !data ? (
              <GamePanel variant="cream">
                <div className="mm-stack" style={{ textAlign: 'center', paddingBlock: 12 }}>
                  <h2 className="mm-display mm-section-title" style={{ justifyContent: 'center' }}>
                    {t('common.errorTitle')}
                  </h2>
                  <GameButton variant="gold" onClick={() => void bootstrapQuery.refetch()}>
                    {t('common.errorRetry')}
                  </GameButton>
                </div>
              </GamePanel>
            ) : (
              <>
                <section
                  id="community-section-news"
                  className="mm-continuous-section mm-env-section mm-env-section--news"
                  aria-labelledby="community-tab-news"
                >
                  <NewsTab
                    locale={locale}
                    authenticated={Boolean(data?.authenticated)}
                    featureFlags={featureFlags}
                    links={links}
                    reducedMotion={reducedMotion}
                    appPaused={appPaused}
                  />
                </section>
                <section
                  id="community-section-creators"
                  className="mm-continuous-section mm-env-section mm-env-section--creators"
                  aria-labelledby="community-tab-creators"
                >
                  <Suspense fallback={<div className="mm-skeleton" style={{ height: 420 }} />}>
                    <CreatorsTab locale={locale} links={links} />
                  </Suspense>
                </section>
                <section
                  id="community-section-events"
                  className="mm-continuous-section mm-env-section mm-env-section--events"
                  aria-labelledby="community-tab-events"
                >
                  <Suspense fallback={<div className="mm-skeleton" style={{ height: 480 }} />}>
                    <EventsTab
                      locale={locale}
                      reducedMotion={reducedMotion}
                      appPaused={appPaused}
                    />
                  </Suspense>
                </section>
              </>
            )}
          </main>

          {hasFullscreenOverlay && (
            <Suspense fallback={null}>
              <SecondaryScreenHost
                stack={screenStack}
                rewardOpening={rewardOpening?.payload ?? null}
                locale={locale}
                authenticated={Boolean(data?.authenticated)}
                reducedMotion={reducedMotion}
                appPaused={appPaused}
                onPopScreen={popScreen}
                onPushScreen={pushScreen}
                onUpdateTopScreen={updateTopScreen}
                onCloseReward={closeReward}
                onCloseCommunity={handleCloseCommunity}
                onJumpToTab={navValue.jumpToSection}
                onGoToHomeEvent={handleGoToHomeEvent}
              />
            </Suspense>
          )}

          {toast && (
            <div
              className={`mm-toast mm-toast--${toast.tone}`}
              role="status"
              aria-live="polite"
              onClick={() => setToast(null)}
            >
              {toast.message}
            </div>
          )}

          <GameModal
            open={closeFallbackOpen}
            title={t('header.closeLabel')}
            closeLabel={t('common.close')}
            onClose={() => setCloseFallbackOpen(false)}
          >
            <p style={{ lineHeight: 1.5, fontSize: 14, color: 'var(--mm-cream-ink)' }}>
              {t('header.standaloneCloseBody')}
            </p>
            <GameButton variant="gold" onClick={() => setCloseFallbackOpen(false)}>
              {t('common.continue')}
            </GameButton>
          </GameModal>
        </div>
      </CommunityNavigationContext.Provider>
    </ToastContext.Provider>
  );
}
