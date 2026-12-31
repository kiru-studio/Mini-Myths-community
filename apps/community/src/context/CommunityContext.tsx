import { CommunityApiClient, createCommunityHooks } from '@minimyths/api-client';
import { createContext, useContext } from 'react';
import { unityBridge } from '@minimyths/unity-bridge';

export const apiClient = new CommunityApiClient({
  baseUrl: '/api',
  onUnauthorized: () => {
    unityBridge.send('refreshSession', { reason: 'unauthorized' });
  },
});

export const communityHooks = createCommunityHooks(apiClient);

export interface ToastController {
  showToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export const ToastContext = createContext<ToastController>({
  showToast: () => undefined,
});

export function useToast() {
  return useContext(ToastContext);
}
