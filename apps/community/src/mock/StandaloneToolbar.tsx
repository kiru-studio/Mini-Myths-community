import type { SupportedLocale } from '@minimyths/contracts';
import type { QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { resetStandaloneMockState } from './standaloneBackend.js';

const LOCALES: Array<{ code: SupportedLocale; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'es', label: 'ES' },
  { code: 'ta', label: 'TA' },
  { code: 'hi', label: 'HI' },
  { code: 'ar', label: 'AR · RTL' },
];

export function StandaloneToolbar({ queryClient }: { queryClient: QueryClient }) {
  const [activeLocale, setActiveLocale] = useState<SupportedLocale>('en');

  const switchLocale = (loc: SupportedLocale) => {
    setActiveLocale(loc);
    window.__miniMythsBridgeReceive?.({
      version: 1,
      requestId: `mock-locale-${Date.now()}`,
      action: 'updatePreferences',
      payload: { locale: loc },
    });
  };

  const handleReset = () => {
    resetStandaloneMockState();
    window.__miniMythsBridgeReceive?.({
      version: 1,
      requestId: `mock-reset-${Date.now()}`,
      action: 'updatePreferences',
      payload: { locale: 'en' },
    });
    setActiveLocale('en');
    void queryClient.invalidateQueries();
  };

  return (
    <div
      data-testid="standalone-preview-bar"
      style={{
        width: 'min(100%, 500px)',
        marginInline: 'auto',
        padding: '6px 10px',
        background: '#08182f',
        borderBottom: '1px solid #264f85',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
        fontSize: 11,
        color: '#b8d3f7',
      }}
    >
      <span style={{ fontWeight: 800, color: '#ffd447', letterSpacing: '0.03em' }}>
        FRONTEND PREVIEW (MOCK API)
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
        {LOCALES.map((loc) => (
          <button
            key={loc.code}
            type="button"
            onClick={() => switchLocale(loc.code)}
            style={{
              padding: '3px 7px',
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 800,
              cursor: 'pointer',
              background: activeLocale === loc.code ? '#ffbe2b' : '#163560',
              color: activeLocale === loc.code ? '#382100' : '#d5e6ff',
              border: '1px solid #3c6ea8',
            }}
          >
            {loc.label}
          </button>
        ))}
        <button
          type="button"
          onClick={handleReset}
          style={{
            padding: '3px 8px',
            borderRadius: 6,
            fontSize: 11,
            fontWeight: 800,
            cursor: 'pointer',
            background: '#642129',
            color: '#ffd6da',
            border: '1px solid #d4525e',
          }}
        >
          Reset Demo
        </button>
      </div>
    </div>
  );
}
