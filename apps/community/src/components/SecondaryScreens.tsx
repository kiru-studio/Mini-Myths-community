import type {
  AnnouncementDetail,
  AnnouncementSummary,
  ArchivedPoll,
  Character,
  CharacterRole,
  PublishedBalanceReport,
  WeeklyEvent,
} from '@minimyths/contracts';
import {
  formatCountdownDuration,
  formatLocalizedDate,
  formatLocalizedDateRange,
  formatLocalizedNumber,
  useTranslation,
} from '@minimyths/localization';
import {
  ChampionsCrownIcon,
  ChevronIcon,
  GameButton,
  GamePicture,
  MythsHelmetIcon,
  sfxPlayer,
} from '@minimyths/ui';
import { useEffect, useMemo, useState } from 'react';
import { EditorialContent } from './EditorialContent.js';
import { FullScreenScreen } from './FullScreenScreen.js';

function formatCategoryLabel(category: string): string {
  return category.replace(/[_-]+/g, ' ').trim().toUpperCase();
}

export function NewsArchiveScreen({
  items,
  unreadIds,
  locale,
  backLabel,
  closeLabel,
  initialScrollTop,
  onScrollPositionChange,
  onOpenArticle,
  onBack,
  onCloseCommunity,
}: {
  items: AnnouncementSummary[];
  unreadIds: Set<string>;
  locale: string;
  backLabel: string;
  closeLabel: string;
  initialScrollTop?: number;
  onScrollPositionChange?: (y: number) => void;
  onOpenArticle: (id: string) => void;
  onBack: () => void;
  onCloseCommunity: () => void;
}) {
  const { t } = useTranslation();
  const recent = items.slice(0, 2);
  const earlier = items.slice(2);

  const renderGroup = (label: string, groupItems: AnnouncementSummary[]) => {
    if (groupItems.length === 0) return null;
    return (
      <section className="mm-stack" style={{ gap: 8 }}>
        <h3 className="mm-ed-group-kicker">{label}</h3>
        <div className="mm-stack" style={{ gap: 8 }}>
          {groupItems.map((item) => {
            const unread = unreadIds.has(item.id);
            return (
              <button
                key={item.id}
                type="button"
                className="mm-archive-card"
                data-testid={`archive-item-${item.slug}`}
                onClick={() => {
                  sfxPlayer.play('button_press');
                  onOpenArticle(item.id);
                }}
              >
                <div className="mm-archive-card-thumb">
                  <GamePicture
                    src={item.heroImageUrl}
                    webpSrc={item.heroWebpUrl}
                    avifSrc={item.heroAvifUrl}
                    alt=""
                    width={96}
                    height={54}
                  />
                  {item.pinned && <span className="mm-archive-pin">★</span>}
                </div>
                <div className="mm-stack" style={{ gap: 3, minWidth: 0, flex: 1 }}>
                  <div className="mm-row mm-between" style={{ gap: 6 }}>
                    <span className="mm-badge mm-badge--soft">
                      {formatCategoryLabel(item.category)}
                    </span>
                    <span className="mm-muted" style={{ fontSize: 11 }}>
                      {formatLocalizedDate(item.publishedAt, locale)}
                    </span>
                  </div>
                  <div className="mm-row" style={{ gap: 6, alignItems: 'baseline' }}>
                    {unread && <span className="mm-unread-dot" aria-hidden="true" />}
                    <span className="mm-archive-card-title">{item.title}</span>
                  </div>
                  <p className="mm-muted mm-archive-card-summary">{item.summary}</p>
                </div>
                <ChevronIcon direction="right" />
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <FullScreenScreen
      title={t('news.archive')}
      backLabel={backLabel}
      closeLabel={closeLabel}
      theme="archives"
      testId="news-archive-screen"
      initialScrollTop={initialScrollTop}
      onScrollPositionChange={onScrollPositionChange}
      onBack={onBack}
      onCloseCommunity={onCloseCommunity}
    >
      {items.length === 0 ? (
        <div className="mm-empty-card">
          <p className="mm-muted">{t('news.archiveEmpty')}</p>
        </div>
      ) : (
        <div className="mm-stack" style={{ gap: 16 }}>
          {renderGroup(t('editorial.archiveRecent'), recent)}
          {renderGroup(t('editorial.archiveEarlier'), earlier)}
        </div>
      )}
    </FullScreenScreen>
  );
}

export function ArticleReaderScreen({
  article,
  isLoading,
  isError,
  charactersById,
  locale,
  backLabel,
  closeLabel,
  onRetry,
  onBack,
  onCloseCommunity,
  onJumpToTab,
}: {
  article: AnnouncementDetail | undefined;
  isLoading: boolean;
  isError: boolean;
  charactersById: Map<string, Character>;
  locale: string;
  backLabel: string;
  closeLabel: string;
  onRetry: () => void;
  onBack: () => void;
  onCloseCommunity: () => void;
  onJumpToTab: (tab: 'news' | 'creators' | 'events') => void;
}) {
  const { t } = useTranslation();

  return (
    <FullScreenScreen
      title={article ? formatCategoryLabel(article.category) : t('news.heading')}
      backLabel={backLabel}
      closeLabel={closeLabel}
      theme="archives"
      testId="article-reader-screen"
      onBack={onBack}
      onCloseCommunity={onCloseCommunity}
    >
      {isLoading ? (
        <div className="mm-stack" style={{ gap: 12 }}>
          <div className="mm-skeleton" style={{ height: 196, borderRadius: 16 }} />
          <div className="mm-skeleton" style={{ height: 28, width: '75%' }} />
          <div className="mm-skeleton" style={{ height: 120 }} />
        </div>
      ) : isError ? (
        <div className="mm-inline-error">
          <span>{t('common.errorTitle')}</span>
          <GameButton variant="gold" size="sm" onClick={onRetry}>
            {t('common.errorRetry')}
          </GameButton>
        </div>
      ) : article ? (
        <article className="mm-article-reader">
          <div className="mm-article-hero">
            <GamePicture
              src={article.heroImageUrl}
              webpSrc={article.heroWebpUrl}
              avifSrc={article.heroAvifUrl}
              alt={article.title}
              eager
            />
            <div className="mm-hero-scrim" />
            <span className="mm-badge mm-badge--gold mm-article-cat">
              {formatCategoryLabel(article.category)}
            </span>
          </div>

          <header className="mm-article-header">
            <h1 className="mm-display mm-article-title">{article.title}</h1>
            <div className="mm-row mm-between mm-article-meta">
              <span>{t('editorial.publishedBy', { author: article.authorDisplay })}</span>
              <span>{formatLocalizedDate(article.publishedAt, locale)}</span>
            </div>
            {article.tags && article.tags.length > 0 && (
              <div className="mm-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {article.tags.map((tag) => (
                  <span key={tag} className="mm-tag-pill">
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </header>

          <EditorialContent
            markdown={article.bodyMarkdown}
            charactersById={charactersById}
            labels={{
              devNote: t('editorial.devNote'),
              buffTag: t('editorial.buffTag'),
              nerfTag: t('editorial.nerfTag'),
              reworkTag: t('editorial.reworkTag'),
              watchVideo: t('editorial.watchVideo'),
              openLink: t('editorial.openLink'),
            }}
            onOpenInternalTab={(tab) => {
              onBack();
              onJumpToTab(tab);
            }}
          />

          <footer className="mm-article-end">
            <span className="mm-article-end-line" aria-hidden="true" />
            <span className="mm-article-end-label">{t('editorial.endOfDispatch')}</span>
            <span className="mm-article-end-line" aria-hidden="true" />
          </footer>
        </article>
      ) : null}
    </FullScreenScreen>
  );
}

export function BalanceReportsScreen({
  reports,
  selectedMonthKey,
  isLoading,
  isError,
  charactersById,
  backLabel,
  closeLabel,
  onSelectMonth,
  onRetry,
  onBack,
  onCloseCommunity,
}: {
  reports: PublishedBalanceReport[];
  selectedMonthKey: string | null;
  isLoading: boolean;
  isError: boolean;
  charactersById: Map<string, Character>;
  backLabel: string;
  closeLabel: string;
  onSelectMonth: (monthKey: string | null) => void;
  onRetry: () => void;
  onBack: () => void;
  onCloseCommunity: () => void;
}) {
  const { t } = useTranslation();
  const current = reports.find((r) => r.monthKey === selectedMonthKey) ?? null;

  const handleHeaderBack = () => {
    if (current) {
      onSelectMonth(null);
      return;
    }
    onBack();
  };

  return (
    <FullScreenScreen
      title={current ? current.monthLabel.toUpperCase() : t('news.balance.archiveTitle')}
      backLabel={current ? t('news.backToArchive') : backLabel}
      closeLabel={closeLabel}
      theme="archives"
      testId="balance-reports-screen"
      onBack={handleHeaderBack}
      onCloseCommunity={onCloseCommunity}
    >
      {isLoading ? (
        <div className="mm-stack" style={{ gap: 10 }}>
          <div className="mm-skeleton" style={{ height: 74 }} />
          <div className="mm-skeleton" style={{ height: 74 }} />
        </div>
      ) : isError ? (
        <div className="mm-inline-error">
          <span>{t('common.errorTitle')}</span>
          <GameButton variant="gold" size="sm" onClick={onRetry}>
            {t('common.errorRetry')}
          </GameButton>
        </div>
      ) : current ? (
        <div className="mm-stack" style={{ gap: 14 }}>
          <div className="mm-report-banner-meta">
            <span className="mm-badge mm-badge--gold">{current.participationTier}</span>
            <span className="mm-muted" style={{ fontSize: 12 }}>
              {t('news.balance.archiveSubtitle')}
            </span>
          </div>

          <section className="mm-report-section is-buff">
            <h3 className="mm-display mm-report-col-title">↑ {t('news.balance.topBuffs')}</h3>
            <div className="mm-stack" style={{ gap: 9 }}>
              {current.topBuffs.map((entry, idx) => {
                const char = charactersById.get(entry.characterId);
                return (
                  <div key={entry.characterId} className="mm-report-entry">
                    <span className="mm-report-rank">#{idx + 1}</span>
                    {char && (
                      <span className="mm-report-avatar">
                        <GamePicture
                          src={char.portraitUrl}
                          webpSrc={char.portraitWebpUrl}
                          avifSrc={char.portraitAvifUrl}
                          alt=""
                          width={34}
                          height={34}
                          fit="contain"
                        />
                      </span>
                    )}
                    <div className="mm-stack mm-grow" style={{ gap: 4, minWidth: 0 }}>
                      <div className="mm-row mm-between">
                        <strong style={{ fontSize: 13.5 }}>{entry.characterName}</strong>
                        <span className="mm-report-pct is-buff">{entry.sharePercent}%</span>
                      </div>
                      <div className="mm-poll-bar-track">
                        <span
                          className="mm-poll-bar-fill is-buff"
                          style={{ width: `${entry.sharePercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="mm-report-section is-nerf">
            <h3 className="mm-display mm-report-col-title is-nerf">↓ {t('news.balance.topNerfs')}</h3>
            <div className="mm-stack" style={{ gap: 9 }}>
              {current.topNerfs.map((entry, idx) => {
                const char = charactersById.get(entry.characterId);
                return (
                  <div key={entry.characterId} className="mm-report-entry">
                    <span className="mm-report-rank">#{idx + 1}</span>
                    {char && (
                      <span className="mm-report-avatar">
                        <GamePicture
                          src={char.portraitUrl}
                          webpSrc={char.portraitWebpUrl}
                          avifSrc={char.portraitAvifUrl}
                          alt=""
                          width={34}
                          height={34}
                          fit="contain"
                        />
                      </span>
                    )}
                    <div className="mm-stack mm-grow" style={{ gap: 4, minWidth: 0 }}>
                      <div className="mm-row mm-between">
                        <strong style={{ fontSize: 13.5 }}>{entry.characterName}</strong>
                        <span className="mm-report-pct is-nerf">{entry.sharePercent}%</span>
                      </div>
                      <div className="mm-poll-bar-track">
                        <span
                          className="mm-poll-bar-fill is-nerf"
                          style={{ width: `${entry.sharePercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {current.developerSummary && (
            <aside className="mm-ed-callout is-dev">
              <span className="mm-ed-callout-tag">{t('editorial.devNote')}</span>
              <p className="mm-ed-callout-text">{current.developerSummary}</p>
            </aside>
          )}
        </div>
      ) : reports.length === 0 ? (
        <div className="mm-empty-card">
          <p className="mm-muted">{t('news.balance.archiveEmpty')}</p>
        </div>
      ) : (
        <div className="mm-stack" style={{ gap: 9 }}>
          <p className="mm-muted" style={{ fontSize: 12.5 }}>
            {t('news.balance.archiveSubtitle')}
          </p>
          {reports.map((rep) => (
            <button
              key={rep.id}
              type="button"
              className="mm-archive-row"
              data-testid={`report-item-${rep.monthKey}`}
              onClick={() => {
                sfxPlayer.play('button_press');
                onSelectMonth(rep.monthKey);
              }}
            >
              <div className="mm-stack" style={{ gap: 2, textAlign: 'start' }}>
                <span style={{ fontWeight: 900, fontSize: 14.5 }}>{rep.monthLabel}</span>
                <span className="mm-muted" style={{ fontSize: 11.5 }}>
                  {rep.participationTier}
                </span>
              </div>
              <ChevronIcon direction="right" />
            </button>
          ))}
        </div>
      )}
    </FullScreenScreen>
  );
}

export function PollArchiveScreen({
  polls,
  isLoading,
  isError,
  locale,
  backLabel,
  closeLabel,
  onRetry,
  onBack,
  onCloseCommunity,
}: {
  polls: ArchivedPoll[];
  isLoading: boolean;
  isError: boolean;
  locale: string;
  backLabel: string;
  closeLabel: string;
  onRetry: () => void;
  onBack: () => void;
  onCloseCommunity: () => void;
}) {
  const { t } = useTranslation();

  return (
    <FullScreenScreen
      title={t('news.poll.archiveTitle')}
      backLabel={backLabel}
      closeLabel={closeLabel}
      theme="archives"
      testId="poll-archive-screen"
      onBack={onBack}
      onCloseCommunity={onCloseCommunity}
    >
      {isLoading ? (
        <div className="mm-skeleton" style={{ height: 140 }} />
      ) : isError ? (
        <div className="mm-inline-error">
          <span>{t('common.errorTitle')}</span>
          <GameButton variant="gold" size="sm" onClick={onRetry}>
            {t('common.errorRetry')}
          </GameButton>
        </div>
      ) : polls.length === 0 ? (
        <div className="mm-empty-card">
          <p className="mm-muted">{t('news.poll.archiveEmpty')}</p>
        </div>
      ) : (
        <div className="mm-stack" style={{ gap: 12 }}>
          {polls.map((ap) => {
            const topPct = Math.max(...ap.options.map((o) => o.percentage));
            return (
              <div key={ap.id} className="mm-poll-archive-card">
                <div className="mm-row mm-between" style={{ gap: 8 }}>
                  <span className="mm-muted" style={{ fontSize: 11.5 }}>
                    {formatLocalizedDate(ap.closedAt, locale)}
                  </span>
                  <span className="mm-badge mm-badge--soft">
                    {t('news.poll.totalVotes', {
                      count: formatLocalizedNumber(ap.totalVotes, locale),
                    })}
                  </span>
                </div>
                <strong style={{ fontSize: 15, color: 'var(--mm-cream-ink)' }}>{ap.question}</strong>
                <div className="mm-stack" style={{ gap: 7 }}>
                  {ap.options.map((o) => {
                    const isWinner = o.percentage === topPct;
                    return (
                      <div key={o.id} className={`mm-poll-arch-row ${isWinner ? 'is-winner' : ''}`}>
                        <div className="mm-row mm-between" style={{ fontSize: 13, fontWeight: 800 }}>
                          <span>
                            {isWinner ? '★ ' : ''}
                            {o.label}
                          </span>
                          <span>{o.percentage}%</span>
                        </div>
                        <div className="mm-poll-bar-track">
                          <span
                            className={`mm-poll-bar-fill ${isWinner ? 'is-winner' : ''}`}
                            style={{ width: `${o.percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </FullScreenScreen>
  );
}

export function WeeklyEventScreen({
  week,
  locale,
  backLabel,
  closeLabel,
  onBack,
  onCloseCommunity,
  onGoToHomeEvent,
}: {
  week: WeeklyEvent;
  locale: string;
  backLabel: string;
  closeLabel: string;
  onBack: () => void;
  onCloseCommunity: () => void;
  onGoToHomeEvent: (w: WeeklyEvent) => void;
}) {
  const { t } = useTranslation();

  return (
    <FullScreenScreen
      title={t('events.weekLabel', { num: week.weekNumber })}
      backLabel={backLabel}
      closeLabel={closeLabel}
      theme="arena"
      testId="weekly-event-screen"
      onBack={onBack}
      onCloseCommunity={onCloseCommunity}
    >
      <div className="mm-stack" style={{ gap: 14 }}>
        {week.iconKey === 'trophy' ? (
          <div className="mm-article-hero">
            <GamePicture src="/assets/banner_asgard_victory.png" alt={week.title} eager />
            <div className="mm-hero-scrim" />
            {week.status === 'live' && (
              <span className="mm-live-pill mm-article-cat">● {t('common.liveNow')}</span>
            )}
          </div>
        ) : (
          <div className="mm-weekly-hero-badge">
            <div className="mm-week-icon" style={{ width: 64, height: 64 }}>
              <GamePicture src={week.iconUrl} alt="" width={54} height={54} fit="contain" eager />
            </div>
            {week.status === 'live' && (
              <span className="mm-live-pill">● {t('common.liveNow')}</span>
            )}
          </div>
        )}

        <div className="mm-stack" style={{ gap: 6 }}>
          <h1 className="mm-display mm-article-title">{week.title}</h1>
          <div className="mm-row mm-between" style={{ gap: 8 }}>
            <span className="mm-weekly-detail-meta">
              {formatLocalizedDateRange(week.startsAt, week.endsAt, locale)}
            </span>
            {week.countdownSeconds !== null && (
              <span className="mm-badge mm-badge--gold">
                {week.status === 'live'
                  ? t('events.endsIn', { time: formatCountdownDuration(week.countdownSeconds) })
                  : t('events.startsIn', { time: formatCountdownDuration(week.countdownSeconds) })}
              </span>
            )}
          </div>
        </div>

        <div className="mm-weekly-detail-card">
          <p className="mm-weekly-detail-desc">{week.description}</p>
        </div>

        {week.status === 'live' && (
          <GameButton
            variant="gold"
            fullWidth
            onClick={() => {
              onBack();
              onGoToHomeEvent(week);
            }}
          >
            {t('events.goToEvent')} →
          </GameButton>
        )}
      </div>
    </FullScreenScreen>
  );
}

export function CharacterPickerScreen({
  mode,
  roster,
  initialCandidateId,
  oppositeAssignedId,
  backLabel,
  closeLabel,
  onConfirm,
  onBack,
  onCloseCommunity,
}: {
  mode: 'buff' | 'nerf';
  roster: Character[];
  initialCandidateId: string;
  oppositeAssignedId: string;
  backLabel: string;
  closeLabel: string;
  onConfirm: (characterId: string) => void;
  onBack: () => void;
  onCloseCommunity: () => void;
}) {
  const { t } = useTranslation();
  const [role, setRole] = useState<CharacterRole>('Myth');
  const [search, setSearch] = useState('');
  const [candidateId, setCandidateId] = useState(initialCandidateId);

  useEffect(() => {
    setCandidateId(initialCandidateId);
  }, [initialCandidateId, mode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roster.filter(
      (c) =>
        c.role === role &&
        (!q || c.name.toLowerCase().includes(q) || c.mythology.toLowerCase().includes(q))
    );
  }, [roster, role, search]);

  const chosenChar = roster.find((c) => c.id === candidateId);

  return (
    <FullScreenScreen
      title={mode === 'buff' ? t('news.balance.pickerTitleBuff') : t('news.balance.pickerTitleNerf')}
      backLabel={backLabel}
      closeLabel={closeLabel}
      theme="archives"
      testId="character-picker-screen"
      onBack={onBack}
      onCloseCommunity={onCloseCommunity}
    >
      <div className="mm-stack" style={{ gap: 10 }}>
        <div className="mm-twocol">
          <GameButton
            variant={role === 'Myth' ? 'gold' : 'blue'}
            size="sm"
            data-testid="roster-tab-myths"
            onClick={() => setRole('Myth')}
          >
            <MythsHelmetIcon />
            <span>{t('news.balance.tabMyths')}</span>
          </GameButton>
          <GameButton
            variant={role === 'Champion' ? 'gold' : 'blue'}
            size="sm"
            data-testid="roster-tab-champions"
            onClick={() => setRole('Champion')}
          >
            <ChampionsCrownIcon />
            <span>{t('news.balance.tabChampions')}</span>
          </GameButton>
        </div>

        <input
          type="search"
          className="mm-picker-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('news.balance.pickerSearchPlaceholder')}
          aria-label={t('news.balance.pickerSearchPlaceholder')}
          maxLength={32}
        />

        <div className="mm-roster-grid is-fullscreen">
          {filtered.map((char, idx) => {
            const disabled = char.id === oppositeAssignedId;
            const isSelected = candidateId === char.id;
            const roleClass = char.role === 'Champion' ? 'is-champion' : 'is-myth';
            return (
              <button
                key={char.id}
                type="button"
                data-testid={`roster-char-${char.id}`}
                disabled={disabled}
                className={`mm-roster-card ${roleClass} ${isSelected ? 'is-selected' : ''}`}
                onClick={() => {
                  sfxPlayer.play('vote_select');
                  setCandidateId(char.id);
                }}
              >
                <div className="mm-roster-thumb">
                  <GamePicture
                    src={char.portraitUrl}
                    webpSrc={char.portraitWebpUrl}
                    avifSrc={char.portraitAvifUrl}
                    alt={char.name}
                    width={62}
                    height={62}
                    fit="contain"
                    eager={idx < 12}
                  />
                </div>
                <span style={{ fontWeight: 900, fontSize: 12.5 }}>{char.name}</span>
                <span className="mm-roster-origin">
                  {disabled ? t('news.balance.alreadyAssignedOther') : char.mythology}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mm-picker-sticky-confirm">
          {chosenChar && (
            <span className="mm-picker-selected-hint">
              {chosenChar.name} · {chosenChar.mythology}
            </span>
          )}
          <GameButton
            variant="gold"
            fullWidth
            data-testid="confirm-character-pick"
            disabled={!candidateId}
            onClick={() => onConfirm(candidateId)}
          >
            {t('news.balance.confirmSelection')}
          </GameButton>
        </div>
      </div>
    </FullScreenScreen>
  );
}
