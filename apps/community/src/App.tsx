import type { CommunityTab } from '@minimyths/contracts';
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
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { apiClient, communityHooks, ToastContext } from './context/CommunityContext.js';
import { NewsTab } from './tabs/NewsTab.js';

const CreatorsTab = lazy(() =>
  import('./tabs/CreatorsTab.js').then((m) => ({ default: m.CreatorsTab }))
);
const EventsTab = lazy(() =>
  import('./tabs/EventsTab.js').then((m) => ({ default: m.EventsTab }))
);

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

  const scrollPositions = useRef<Record<CommunityTab, number>>({
    news: 0,
    creators: 0,
    events: 0,
  });
  const toastTimer = useRef<number | null>(null);
  const devAutoAuthAttempted = useRef(false);

  const showToast = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const bootstrapQuery = communityHooks.useBootstrapQuery(locale);
  const exchangeMutation = communityHooks.useExchangeSessionMutation();
  const analyticsMutation = communityHooks.useAnalyticsEventMutation();

  // Initialize i18n cleanly
  useEffect(() => {
    void initCommunityI18n('en').then(() => {
      setI18nReady(true);
    });
  }, []);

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
        await exchangeMutation.mutateAsync({ grant, platform: 'web', appVersion: '1.0.0', locale: locale as 'en' });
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
        setLocale(prefs.locale);
        void ensureLocaleLoaded(prefs.locale)
          .then((loc) => i18n.changeLanguage(loc).then(() => applyDocumentDirection(loc)));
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
  useEffect(() => {
    const notif = bootstrapQuery.data?.notifications;
    if (!notif) return;
    unityBridge.send('notificationStateChanged', {
      totalUnread: notif.totalUnread,
      hasActionRequired: notif.hasActionRequired,
      tabs: {
        news: notif.tabs.news.unreadCount,
        creators: notif.tabs.creators.unreadCount,
        events: notif.tabs.events.unreadCount,
      },
    });
  }, [bootstrapQuery.data?.notifications]);

  // Attach UniWebView 6 Bridge lifecycle listeners
  useEffect(() => {
    const detach = unityBridge.attach();
    unityBridge.send('ready', {
      appVersion: '1.0.0',
      capabilities: ['uniwebview_channel', 'safe_area', 'android_back'],
    });

    const unsub = unityBridge.subscribe((msg) => {
      switch (msg.action) {
        case 'initializeSession': {
          if (msg.payload.initialTab) setActiveTab(msg.payload.initialTab);
          if (msg.payload.preferences) {
            bridgePrefsApplied.current = true;
            applyPreferences(msg.payload.preferences);
          }
          void exchangeMutation.mutateAsync({
            grant: msg.payload.grant,
            platform: msg.payload.platform,
            appVersion: msg.payload.appVersion,
            locale: msg.payload.preferences?.locale,
          });
          break;
        }
        case 'updatePreferences':
          bridgePrefsApplied.current = true;
          applyPreferences(msg.payload);
          break;
        case 'updatePlayerContext':
          if (msg.payload.locale) {
            bridgePrefsApplied.current = true;
            applyPreferences({ locale: msg.payload.locale });
          }
          void bootstrapQuery.refetch();
          break;
        case 'inventoryUpdated':
        case 'eventUpdated':
          void bootstrapQuery.refetch();
          break;
        case 'appPaused':
          setAppPaused(true);
          break;
        case 'appResumed':
          setAppPaused(false);
          void bootstrapQuery.refetch();
          break;
        case 'sessionInvalidated':
          apiClient.setCsrfToken(null);
          void bootstrapQuery.refetch();
          break;
        case 'androidBackPressed': {
          const openModalClose = document.querySelector<HTMLButtonElement>('.mm-modal-head button');
          if (openModalClose) {
            openModalClose.click();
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
  }, [applyPreferences, bootstrapQuery, exchangeMutation]);

  const handleSwitchTab = (next: CommunityTab) => {
    void sfxPlayer.preload();
    if (next === activeTab) return;
    scrollPositions.current[activeTab] = window.scrollY;
    sfxPlayer.play('tab_switch');
    setActiveTab(next);
    analyticsMutation.mutate({ eventName: 'tab_visited', tab: next });
    requestAnimationFrame(() => {
      window.scrollTo(0, scrollPositions.current[next] ?? 0);
    });
  };

  const handleCloseCommunity = () => {
    const sent = unityBridge.send('closeCommunity', { reason: 'user_button' });
    if (!sent.sent) {
      setCloseFallbackOpen(true);
    }
  };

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
  const notif = data?.notifications;

  return (
    <ToastContext.Provider value={{ showToast }}>
      <div className="mm-shell">
        {offline && (
          <div className="mm-banner-offline" role="status">
            <span>{t('header.offlineBanner')}</span>
            <GameButton variant="gold" size="sm" onClick={() => void bootstrapQuery.refetch()}>
              {t('header.retry')}
            </GameButton>
          </div>
        )}

        <header className="mm-header">
          <div className="mm-header-top">
            <div className="mm-brand-lockup">
              <BrandShieldIcon className="mm-brand-emblem" />
              <div className="mm-stack" style={{ gap: 1 }}>
                <h1 className="mm-display mm-header-title">{t('header.title')}</h1>
                {data?.player && (
                  <span className="mm-header-subtitle">
                    {data.player.displayName} · {data.player.arenaLeague}
                  </span>
                )}
              </div>
            </div>

            <GameButton
              variant="red"
              size="icon"
              soundKey="modal_close"
              data-testid="close-community-btn"
              aria-label={t('header.closeLabel')}
              onClick={handleCloseCommunity}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M3 3l10 10M13 3L3 13"
                  stroke="#fff"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </GameButton>
          </div>

          <nav className="mm-tabs" role="tablist" aria-label="Community navigation">
            {(['news', 'creators', 'events'] as CommunityTab[]).map((tab) => {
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
                  className={`mm-tab ${active ? 'is-active' : ''}`}
                  onClick={() => handleSwitchTab(tab)}
                >
                  {tab === 'news' && <TabNewsIcon active={active} />}
                  {tab === 'creators' && <TabCreatorsIcon active={active} />}
                  {tab === 'events' && <TabEventsIcon active={active} />}
                  <span>{t(`tabs.${tab}`)}</span>
                  {badgeCount > 0 && (
                    <span className="mm-tab-dot" data-testid={`badge-${tab}`}>
                      {badgeCount > 9 ? '9+' : badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        <main className="mm-main" tabIndex={-1}>
          {bootstrapQuery.isError && !data ? (
            <GamePanel variant="cream">
              <div className="mm-stack" style={{ textAlign: 'center', paddingBlock: 12 }}>
                <h2 className="mm-display mm-section-title" style={{ justifyContent: 'center' }}>{t('common.errorTitle')}</h2>
                <GameButton variant="gold" onClick={() => void bootstrapQuery.refetch()}>
                  {t('common.errorRetry')}
                </GameButton>
              </div>
            </GamePanel>
          ) : (
            <Suspense fallback={<div className="mm-skeleton" style={{ height: 280 }} />}>
              {activeTab === 'news' && (
                <NewsTab
                  locale={locale}
                  authenticated={Boolean(data?.authenticated)}
                  featureFlags={featureFlags}
                  links={links}
                  reducedMotion={reducedMotion}
                  appPaused={appPaused}
                />
              )}
              {activeTab === 'creators' && <CreatorsTab locale={locale} links={links} />}
              {activeTab === 'events' && (
                <EventsTab locale={locale} reducedMotion={reducedMotion} appPaused={appPaused} />
              )}
            </Suspense>
          )}
        </main>

        <footer className="mm-footer">
          MINI MYTHS <span>✦</span> COMMUNITY
        </footer>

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
            Inside Mini Myths on iOS/Android, tapping Close sends{' '}
            <code
              style={{
                background: '#e3d8bc',
                color: '#164882',
                padding: '1px 5px',
                borderRadius: 4,
                fontWeight: 800,
              }}
            >
              closeCommunity
            </code>{' '}
            via UniWebView 6 and returns smoothly to the native Home screen.
          </p>
          <GameButton variant="gold" onClick={() => setCloseFallbackOpen(false)}>
            {t('common.continue')}
          </GameButton>
        </GameModal>
      </div>
    </ToastContext.Provider>
  );
}
