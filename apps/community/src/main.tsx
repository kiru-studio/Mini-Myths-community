import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import '@minimyths/design-tokens/tokens.css';
import '@minimyths/ui/styles.css';
import './community.css';

import { ensureI18nInitializedSync, I18nextProvider } from '@minimyths/localization';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';

const i18nInstance = ensureI18nInitializedSync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error && typeof error === 'object' && 'status' in error) {
          const status = Number((error as { status: number }).status);
          if (status >= 400 && status < 500) return false;
        }
        return failureCount < 1;
      },
      refetchOnWindowFocus: false,
    },
  },
});

async function boot() {
  let toolbar: ReactNode = null;
  if (import.meta.env.VITE_STANDALONE_MOCK === 'true') {
    const { installStandaloneMockFetch, isStandaloneDebugMode } = await import(
      './mock/standaloneBackend.js'
    );
    installStandaloneMockFetch();

    if (isStandaloneDebugMode()) {
      const { StandaloneToolbar } = await import('./mock/StandaloneToolbar.js');
      toolbar = <StandaloneToolbar queryClient={queryClient} />;
    }
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <I18nextProvider i18n={i18nInstance}>
        <QueryClientProvider client={queryClient}>
          {toolbar}
          <App />
        </QueryClientProvider>
      </I18nextProvider>
    </StrictMode>
  );
}

void boot();
