import type { SupportedLocale } from '@minimyths/contracts';
import type { QueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  getStandaloneMockScenario,
  type MockScenario,
  resetStandaloneMockState,
  setStandaloneMockScenario,
  simulateStandaloneDailyReset,
} from './standaloneBackend.js';

const LOCALES: Array<{ code: SupportedLocale; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'es', label: 'ES' },
  { code: 'ta', label: 'TA' },
  { code: 'hi', label: 'HI' },
  { code: 'ar', label: 'AR · RTL' },
];

const SCENARIOS: Array<{ id: MockScenario; label: string }> = [
  { id: 'active', label: 'Active (38.4K)' },
  { id: 'ready_box', label: 'Box Ready (50K)' },
  { id: 'ineligible', label: 'Ineligible (2/5)' },
  { id: 'grace_period', label: 'Grace Period' },
  { id: 'offline_error', label: 'Network Error' },
];

export function StandaloneToolbar({ queryClient }: { queryClient: QueryClient }) {
  const [activeLocale, setActiveLocale] = useState<SupportedLocale>('en');
  const [scenario, setScenario] = useState<MockScenario>(() => getStandaloneMockScenario());

  const switchLocale = (loc: SupportedLocale) => {
    setActiveLocale(loc);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = loc;
    }
    window.__miniMythsBridgeReceive?.({
      version: 1,
      requestId: `mock-locale-${Date.now()}`,
      action: 'updatePreferences',
      payload: { locale: loc },
    });
    void queryClient.invalidateQueries({ queryKey: ['polls'] });
  };

  const handleScenarioChange = (next: MockScenario) => {
    const prev = scenario;
    setScenario(next);
    setStandaloneMockScenario(next);
    if (next === 'offline_error' || prev === 'offline_error') {
      void queryClient.resetQueries();
    } else {
      void queryClient.invalidateQueries();
    }
  };

  const handleDailyReset = () => {
    simulateStandaloneDailyReset();
    void queryClient.invalidateQueries();
  };

  const handleReset = () => {
    resetStandaloneMockState();
    setScenario('active');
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
        display: 'grid',
        gap: 6,
        fontSize: 11,
        color: '#b8d3f7',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <span style={{ fontWeight: 800, color: '#ffd447', letterSpacing: '0.03em' }}>
          DEBUG SANDBOX (?debug=1)
        </span>
        <div
          style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}
          title="Simulate native Mini Myths game language preference via bridge"
        >
          {LOCALES.map((loc) => (
            <button
              key={loc.code}
              type="button"
              data-testid={`preview-locale-${loc.code}`}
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
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontWeight: 700, color: '#9ac2f2' }}>State:</span>
          <select
            aria-label="Mock Scenario"
            data-testid="preview-scenario-select"
            value={scenario}
            onChange={(e) => handleScenarioChange(e.target.value as MockScenario)}
            style={{
              padding: '3px 6px',
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 700,
              background: '#163560',
              color: '#ffffff',
              border: '1px solid #3c6ea8',
            }}
          >
            {SCENARIOS.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.label}
              </option>
            ))}
          </select>
        </label>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            data-testid="preview-daily-reset"
            onClick={handleDailyReset}
            style={{
              padding: '3px 8px',
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 800,
              cursor: 'pointer',
              background: '#163560',
              color: '#d5e6ff',
              border: '1px solid #3c6ea8',
            }}
          >
            Daily Reset
          </button>
          <button
            type="button"
            data-testid="preview-reset-demo"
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
    </div>
  );
}
