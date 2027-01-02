import type { WeeklyEvent } from '@minimyths/contracts';
import { createContext, useContext } from 'react';
import type { RewardOpeningPayload } from '../components/FullScreenRewardOpening.js';

export type ScreenEntry =
  | { id: 'news_archive'; scrollTop: number; savedWindowY: number }
  | { id: 'article'; articleId: string; savedWindowY: number }
  | { id: 'balance_reports'; monthKey: string | null; savedWindowY: number }
  | { id: 'poll_archive'; savedWindowY: number }
  | { id: 'weekly_event'; week: WeeklyEvent; savedWindowY: number }
  | {
      id: 'character_picker';
      mode: 'buff' | 'nerf';
      initialCharId: string;
      oppositeCharId: string;
      onConfirm: (characterId: string) => void;
      savedWindowY: number;
    };

export interface CommunityNavigationValue {
  openNewsArchive: () => void;
  openArticle: (articleId: string) => void;
  openBalanceReports: (monthKey?: string | null) => void;
  openPollArchive: () => void;
  openWeeklyEvent: (week: WeeklyEvent) => void;
  openCharacterPicker: (params: {
    mode: 'buff' | 'nerf';
    initialCharId: string;
    oppositeCharId: string;
    onConfirm: (characterId: string) => void;
  }) => void;
  openRewardOpening: (payload: RewardOpeningPayload) => void;
  jumpToSection: (tab: 'news' | 'creators' | 'events') => void;
}

const NOOP = () => undefined;

export const CommunityNavigationContext = createContext<CommunityNavigationValue>({
  openNewsArchive: NOOP,
  openArticle: NOOP,
  openBalanceReports: NOOP,
  openPollArchive: NOOP,
  openWeeklyEvent: NOOP,
  openCharacterPicker: NOOP,
  openRewardOpening: NOOP,
  jumpToSection: NOOP,
});

export function useCommunityNavigation() {
  return useContext(CommunityNavigationContext);
}
