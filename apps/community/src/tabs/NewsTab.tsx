import type {
  AnnouncementSummary,
  Character,
  CharacterRole,
  FeedbackCategory,
  FeatureFlags,
  SocialLinks,
  SupportedLocale,
} from '@minimyths/contracts';
import {
  formatCountdownDuration,
  formatLocalizedDate,
  formatLocalizedNumber,
  useTranslation,
} from '@minimyths/localization';
import {
  ArchiveIcon,
  BalanceScaleIcon,
  ChampionsCrownIcon,
  ChevronIcon,
  DiscordIcon,
  FeedbackBugIcon,
  GameButton,
  GameModal,
  GamePanel,
  GamePicture,
  MythsHelmetIcon,
  RedditIcon,
  RedeemTicketIcon,
  RewardShowcase,
  sfxPlayer,
  YouTubeIcon,
} from '@minimyths/ui';
import { unityBridge } from '@minimyths/unity-bridge';
import { useEffect, useMemo, useRef, useState } from 'react';
import { communityHooks, useToast } from '../context/CommunityContext.js';

declare module '@minimyths/contracts' {
  // Helper local alias if needed
}

function renderSafeParagraphs(markdown: string) {
  return markdown.split(/\n{2,}/).map((block, idx) => {
    const parts = block.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={idx} style={{ lineHeight: 1.55, color: 'var(--mm-cream-ink)', fontSize: 14, fontWeight: 700 }}>
        {parts.map((part, pIdx) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={pIdx} style={{ color: '#14498a', fontWeight: 900 }}>
              {part.slice(2, -2)}
            </strong>
          ) : (
            <span key={pIdx}>{part}</span>
          )
        )}
      </p>
    );
  });
}

export interface NewsTabProps {
  locale: string;
  authenticated: boolean;
  featureFlags: FeatureFlags;
  links: SocialLinks;
  reducedMotion: boolean;
  appPaused: boolean;
}

export function NewsTab({
  locale,
  authenticated,
  featureFlags,
  links,
  reducedMotion,
  appPaused,
}: NewsTabProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const newsQuery = communityHooks.useNewsQuery(locale);
  const rosterQuery = communityHooks.useRosterQuery();
  const balanceQuery = communityHooks.useBalanceVoteStatusQuery();
  const pollQuery = communityHooks.useActivePollQuery();
  const notificationsQuery = communityHooks.useNotificationsQuery();

  const [slideIndex, setSlideIndex] = useState(0);
  const [readerId, setReaderId] = useState<string | null>(null);
  const [readerFromArchive, setReaderFromArchive] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [selectedReportMonth, setSelectedReportMonth] = useState<string | null>(null);
  const [pollArchiveOpen, setPollArchiveOpen] = useState(false);

  const [pickerMode, setPickerMode] = useState<'buff' | 'nerf' | null>(null);
  const [pickerRole, setPickerRole] = useState<CharacterRole>('Myth');
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [pickerCandidateId, setPickerCandidateId] = useState<string>('');
  const [selectedBuffId, setSelectedBuffId] = useState<string>('');
  const [selectedNerfId, setSelectedNerfId] = useState<string>('');

  const [selectedPollOption, setSelectedPollOption] = useState<string>('');

  const [redeemOpen, setRedeemOpen] = useState(false);
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [redeemedReward, setRedeemedReward] = useState<{
    label: string;
    rewardType: 'gold' | 'moondust' | 'myth_box' | 'gems' | 'bundle';
    receiptId: string;
  } | null>(null);

  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState<FeedbackCategory>('bug');
  const [feedbackSubject, setFeedbackSubject] = useState('');
  const [feedbackDescription, setFeedbackDescription] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackReceipt, setFeedbackReceipt] = useState<string | null>(null);

  const [secondsToReset, setSecondsToReset] = useState<number>(0);
  const swipeStart = useRef<{ x: number; y: number; pointerId: number } | null>(null);

  const detailQuery = communityHooks.useAnnouncementDetailQuery(readerId, locale);
  const reportsQuery = communityHooks.useBalanceReportsQuery(reportsOpen);
  const pollArchiveQuery = communityHooks.usePollArchiveQuery(pollArchiveOpen);

  const submitVoteMutation = communityHooks.useSubmitBalanceVoteMutation();
  const submitPollMutation = communityHooks.useSubmitPollVoteMutation();
  const redeemMutation = communityHooks.useRedeemCodeMutation();
  const feedbackMutation = communityHooks.useSubmitFeedbackMutation();
  const markReadMutation = communityHooks.useMarkNotificationReadMutation();
  const analyticsMutation = communityHooks.useAnalyticsEventMutation();

  useEffect(() => {
    if (balanceQuery.data) {
      setSecondsToReset(balanceQuery.data.secondsRemaining);
    }
  }, [balanceQuery.data]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsToReset((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const carouselItems = newsQuery.data?.carousel ?? [];
  const activeSlide: AnnouncementSummary | undefined =
    carouselItems.length > 0 ? carouselItems[slideIndex % carouselItems.length] : undefined;

  const characterMap = useMemo(() => {
    const map = new Map<string, Character>();
    for (const ch of rosterQuery.data?.characters ?? []) {
      map.set(ch.id, ch);
    }
    return map;
  }, [rosterQuery.data]);

  const rosterFiltered = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return (rosterQuery.data?.characters ?? []).filter(
      (c) =>
        c.role === pickerRole &&
        (!q || c.name.toLowerCase().includes(q) || c.mythology.toLowerCase().includes(q))
    );
  }, [rosterQuery.data, pickerRole, pickerSearch]);

  const voteStatus = balanceQuery.data;
  const buffChar = characterMap.get(voteStatus?.todayVote?.buffCharacterId ?? selectedBuffId);
  const nerfChar = characterMap.get(voteStatus?.todayVote?.nerfCharacterId ?? selectedNerfId);
  const unreadAnnouncementIds = new Set(
    notificationsQuery.data?.tabs.news.unreadAnnouncementIds ?? []
  );

  const openAnnouncement = (id: string, fromArchive = false) => {
    setReaderFromArchive(fromArchive);
    setReaderId(id);
    setArchiveOpen(false);
    if (authenticated) {
      markReadMutation.mutate({ targetType: 'announcement', targetId: id });
    }
    analyticsMutation.mutate({ eventName: 'announcement_opened', tab: 'news', metadata: { id } });
  };

  const handleOpenExternal = (url: string | null, label: string) => {
    if (!url) {
      showToast(`${label} destination is not configured yet.`, 'info');
      return;
    }
    try {
      unityBridge.openExternal(url, 'social');
    } catch {
      showToast('Unable to open untrusted destination.', 'error');
    }
  };

  const handleOpenPicker = (mode: 'buff' | 'nerf') => {
    if (voteStatus?.hasVotedToday) return;
    setPickerMode(mode);
    setPickerRole('Myth');
    setPickerSearch('');
    setPickerCandidateId(mode === 'buff' ? selectedBuffId : selectedNerfId);
  };

  const handleSubmitDailyVote = async () => {
    if (!selectedBuffId || !selectedNerfId) return;
    try {
      await submitVoteMutation.mutateAsync({
        buffCharacterId: selectedBuffId,
        nerfCharacterId: selectedNerfId,
      });
      sfxPlayer.play('vote_submit');
      showToast(t('news.balance.voteSuccess'), 'success');
      analyticsMutation.mutate({ eventName: 'balance_vote_submitted', tab: 'news' });
    } catch (err) {
      sfxPlayer.play('error_buzz');
      showToast(err instanceof Error ? err.message : 'Unable to submit vote', 'error');
    }
  };

  const activePoll = pollQuery.data?.poll;
  const handleSubmitPoll = async () => {
    if (!activePoll || !selectedPollOption) return;
    try {
      await submitPollMutation.mutateAsync({
        pollId: activePoll.id,
        vote: { optionId: selectedPollOption },
      });
      sfxPlayer.play('vote_submit');
      showToast(t('news.poll.recorded'), 'success');
      analyticsMutation.mutate({ eventName: 'poll_vote_submitted', tab: 'news' });
    } catch (err) {
      sfxPlayer.play('error_buzz');
      showToast(err instanceof Error ? err.message : 'Unable to submit poll vote', 'error');
    }
  };

  const handleRedeem = async () => {
    if (!redeemCodeInput.trim()) return;
    setRedeemError(null);
    try {
      const res = await redeemMutation.mutateAsync({ code: redeemCodeInput.trim() });
      sfxPlayer.play('reward_claim');
      setRedeemedReward({ label: res.rewardLabel, rewardType: res.rewardType, receiptId: res.receiptId });
      analyticsMutation.mutate({ eventName: 'redeem_attempted', tab: 'news', metadata: { success: true } });
      unityBridge.send('presentReward', {
        receiptId: res.receiptId,
        rewardType: res.rewardType,
        rewardAmount: res.rewardAmount,
        rewardLabel: res.rewardLabel,
      });
    } catch (err) {
      sfxPlayer.play('error_buzz');
      const msg = err instanceof Error ? err.message : 'Invalid reward code';
      setRedeemError(msg);
    }
  };

  const handleFeedback = async () => {
    setFeedbackError(null);
    try {
      const res = await feedbackMutation.mutateAsync({
        category: feedbackCategory,
        subject: feedbackSubject.trim(),
        description: feedbackDescription.trim(),
        clientContext: { locale: locale as SupportedLocale, platform: 'web' },
      });
      sfxPlayer.play('success_chime');
      setFeedbackReceipt(res.referenceCode);
      setFeedbackSubject('');
      setFeedbackDescription('');
      analyticsMutation.mutate({ eventName: 'feedback_submitted', tab: 'news', metadata: { category: feedbackCategory } });
    } catch (err) {
      sfxPlayer.play('error_buzz');
      const msg = err instanceof Error ? err.message : 'Unable to submit feedback';
      setFeedbackError(msg);
      showToast(msg, 'error');
    }
  };

  const currentReport = (reportsQuery.data?.reports ?? []).find((r) => r.monthKey === selectedReportMonth);

  return (
    <div className="mm-tab-stage">
      {/* Official News Carousel */}
      {newsQuery.isLoading ? (
        <div className="mm-panel mm-panel--hero">
          <div className="mm-skeleton" style={{ height: 220 }} />
        </div>
      ) : activeSlide ? (
        <GamePanel variant="hero">
          <div
            className="mm-hero-media"
            style={{ backgroundColor: activeSlide.heroAccent }}
            onPointerDown={(ev) => {
              swipeStart.current = { x: ev.clientX, y: ev.clientY, pointerId: ev.pointerId };
            }}
            onPointerCancel={() => { swipeStart.current = null; }}
            onPointerLeave={() => { swipeStart.current = null; }}
            onPointerUp={(ev) => {
              const start = swipeStart.current;
              swipeStart.current = null;
              if (!start || start.pointerId !== ev.pointerId || carouselItems.length <= 1) return;
              const delta = ev.clientX - start.x;
              const vertical = ev.clientY - start.y;
              if (Math.abs(delta) > 40 && Math.abs(delta) > Math.abs(vertical) * 1.25) {
                setSlideIndex((prev) =>
                  delta < 0
                    ? (prev + 1) % carouselItems.length
                    : (prev - 1 + carouselItems.length) % carouselItems.length
                );
              }
            }}
          >
            <GamePicture
              src={activeSlide.heroImageUrl}
              webpSrc={activeSlide.heroWebpUrl}
              avifSrc={activeSlide.heroAvifUrl}
              alt={activeSlide.title}
              eager
            />
            <div className="mm-hero-scrim" />
            {activeSlide.pinned && (
              <span className="mm-badge mm-badge--gold mm-hero-ribbon">
                ★ {t('news.pinned')}
              </span>
            )}
            {carouselItems.length > 1 && (
              <>
                <button
                  type="button"
                  className="mm-hero-arrow mm-hero-arrow--prev"
                  aria-label={t('news.prevSlide')}
                  onClick={() =>
                    setSlideIndex((prev) => (prev - 1 + carouselItems.length) % carouselItems.length)
                  }
                >
                  <ChevronIcon direction="left" />
                </button>
                <button
                  type="button"
                  className="mm-hero-arrow mm-hero-arrow--next"
                  aria-label={t('news.nextSlide')}
                  onClick={() => setSlideIndex((prev) => (prev + 1) % carouselItems.length)}
                >
                  <ChevronIcon direction="right" />
                </button>
              </>
            )}
          </div>

          <div className="mm-hero-body">
            <h3 className="mm-display mm-hero-title">{activeSlide.title}</h3>
            <p className="mm-muted">{activeSlide.summary}</p>
            <div className="mm-row mm-between">
              <div className="mm-dots" role="tablist" aria-label="News slides">
                {carouselItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.title}
                    aria-selected={idx === slideIndex % carouselItems.length}
                    className={`mm-dot-btn ${idx === slideIndex % carouselItems.length ? 'is-active' : ''}`}
                    onClick={() => setSlideIndex(idx)}
                  />
                ))}
              </div>
              <GameButton
                variant="gold"
                size="sm"
                onClick={() => openAnnouncement(activeSlide.id)}
              >
                {t('news.readMore')}
              </GameButton>
            </div>
          </div>
        </GamePanel>
      ) : null}

      <button
        type="button"
        className="mm-archive-row"
        data-testid="open-news-archive"
        onClick={() => setArchiveOpen(true)}
      >
        <span className="mm-row">
          <ArchiveIcon />
          <span>{t('news.archive')}</span>
        </span>
        <ChevronIcon direction="right" />
      </button>

      {/* Daily Buff or Nerf Voting */}
      {featureFlags.balanceVotingEnabled && (
        <GamePanel variant="cream">
          <div className="mm-section-heading">
            <h2 className="mm-display mm-section-title">
              <BalanceScaleIcon />
              <span>{t('news.balance.heading')}</span>
            </h2>
            <div className="mm-timer-box" aria-label={t('news.balance.resetsIn')}>
              <small>{t('news.balance.resetsIn')}</small>
              <strong data-testid="balance-reset-timer">
                {formatCountdownDuration(secondsToReset)}
              </strong>
            </div>
          </div>
          <p className="mm-muted">{t('news.balance.subtitle')}</p>

          <div className="mm-twocol">
            <button
              type="button"
              className="mm-vote-slot mm-vote-slot--buff"
              data-testid="pick-buff-slot"
              disabled={Boolean(voteStatus?.hasVotedToday)}
              onClick={() => handleOpenPicker('buff')}
            >
              <span className="mm-vote-slot-label">↑ {t('news.balance.buffSlot')}</span>
              <span className="mm-portrait-well">
                {buffChar ? (
                  <GamePicture
                    src={buffChar.portraitUrl}
                    webpSrc={buffChar.portraitWebpUrl}
                    avifSrc={buffChar.portraitAvifUrl}
                    alt={buffChar.name}
                    width={70}
                    height={70}
                    fit="contain"
                  />
                ) : (
                  <span className="mm-vote-plus">+</span>
                )}
              </span>
              <span className="mm-vote-char-name">
                {buffChar ? buffChar.name : t('news.balance.selectCharacter')}
              </span>
            </button>

            <button
              type="button"
              className="mm-vote-slot mm-vote-slot--nerf"
              data-testid="pick-nerf-slot"
              disabled={Boolean(voteStatus?.hasVotedToday)}
              onClick={() => handleOpenPicker('nerf')}
            >
              <span className="mm-vote-slot-label">↓ {t('news.balance.nerfSlot')}</span>
              <span className="mm-portrait-well">
                {nerfChar ? (
                  <GamePicture
                    src={nerfChar.portraitUrl}
                    webpSrc={nerfChar.portraitWebpUrl}
                    avifSrc={nerfChar.portraitAvifUrl}
                    alt={nerfChar.name}
                    width={70}
                    height={70}
                    fit="contain"
                  />
                ) : (
                  <span className="mm-vote-plus">+</span>
                )}
              </span>
              <span className="mm-vote-char-name">
                {nerfChar ? nerfChar.name : t('news.balance.selectCharacter')}
              </span>
            </button>
          </div>

          {voteStatus?.hasVotedToday ? (
            <div data-testid="voted-today-badge" className="mm-voted-banner">
              ✓ {t('news.balance.votedToday')}
            </div>
          ) : (
            <GameButton
              variant="gold"
              fullWidth
              soundKey="vote_submit"
              data-testid="submit-daily-vote"
              disabled={
                !selectedBuffId ||
                !selectedNerfId ||
                selectedBuffId === selectedNerfId ||
                submitVoteMutation.isPending
              }
              onClick={() => void handleSubmitDailyVote()}
            >
              {t('news.balance.submitVote')}
            </GameButton>
          )}

          {/* CRITICAL: Only Voting Results Archive button — NO locked current-month panel */}
          <button
            type="button"
            className="mm-archive-row"
            data-testid="open-balance-reports"
            onClick={() => {
              setSelectedReportMonth(null);
              setReportsOpen(true);
            }}
          >
            <span className="mm-row">
              <ArchiveIcon />
              <span>{t('news.balance.archiveButton')}</span>
            </span>
            <ChevronIcon direction="right" />
          </button>
        </GamePanel>
      )}

      {/* General Community Poll */}
      {featureFlags.pollsEnabled && (
        <GamePanel variant="cream">
          <div className="mm-section-heading">
            <h2 className="mm-display mm-section-title">{t('news.poll.heading')}</h2>
            {activePoll && (
              <span className="mm-badge mm-badge--dark">
                {formatCountdownDuration(activePoll.secondsRemaining)}
              </span>
            )}
          </div>

          {activePoll ? (
            <>
              <p className="mm-poll-question" dir="auto">{activePoll.question}</p>
              <div className="mm-stack">
                {activePoll.options.map((opt) => {
                  const chosen = activePoll.hasVoted
                    ? activePoll.selectedOptionId === opt.id
                    : selectedPollOption === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`poll-option-${opt.id}`}
                      disabled={activePoll.hasVoted}
                      className={`mm-poll-option ${chosen ? 'is-selected' : ''}`}
                      onClick={() => {
                        sfxPlayer.play('vote_select');
                        setSelectedPollOption(opt.id);
                      }}
                    >
                      <div className="mm-row mm-between">
                        <span className="mm-row" style={{ gap: 8 }}>
                          {!activePoll.hasVoted && (
                            <span className="mm-poll-radio" aria-hidden="true" />
                          )}
                          <span dir="auto">{opt.label}</span>
                        </span>
                        <span className="mm-poll-option-pct">
                          {activePoll.hasVoted ? `${opt.percentage ?? 0}%` : ''}
                        </span>
                      </div>
                      {activePoll.hasVoted && (
                        <div className="mm-poll-bar-track">
                          <span
                            className="mm-poll-bar-fill"
                            style={{ width: `${opt.percentage ?? 0}%` }}
                          />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {activePoll.hasVoted ? (
                <div className="mm-row mm-between" style={{ fontSize: 13, fontWeight: 800 }}>
                  <span style={{ color: '#167a29' }}>✓ {t('news.poll.recorded')}</span>
                  <span className="mm-muted">
                    {t('news.poll.totalVotes', {
                      count: formatLocalizedNumber(activePoll.totalVotes ?? 0, locale),
                    })}
                  </span>
                </div>
              ) : (
                <GameButton
                  variant="gold"
                  fullWidth
                  soundKey="vote_submit"
                  data-testid="submit-poll-vote"
                  disabled={!selectedPollOption || submitPollMutation.isPending}
                  onClick={() => void handleSubmitPoll()}
                >
                  {t('news.poll.voteAction')}
                </GameButton>
              )}
            </>
          ) : (
            <p className="mm-muted">{t('news.poll.noActive')}</p>
          )}

          <button
            type="button"
            className="mm-archive-row"
            data-testid="open-poll-archive"
            onClick={() => setPollArchiveOpen(true)}
          >
            <span className="mm-row">
              <ArchiveIcon />
              <span>{t('news.poll.archiveButton')}</span>
            </span>
            <ChevronIcon direction="right" />
          </button>
        </GamePanel>
      )}

      {/* Community Links, Redeem Code, Bug & Feedback */}
      <div className="mm-stack" style={{ gap: 8 }}>
        <h3 className="mm-display mm-section-subtitle-sky">
          {t('news.communityLinks.heading')}
        </h3>
        <div className="mm-social-grid">
          <GameButton
            variant="blue"
            size="sm"
            className="mm-btn--discord"
            onClick={() => handleOpenExternal(links.discordUrl, 'Discord')}
          >
            <DiscordIcon />
            <span>{t('news.communityLinks.discord')}</span>
          </GameButton>
          <GameButton
            variant="blue"
            size="sm"
            className="mm-btn--youtube"
            onClick={() => handleOpenExternal(links.youtubeUrl, 'YouTube')}
          >
            <YouTubeIcon />
            <span>{t('news.communityLinks.youtube')}</span>
          </GameButton>
          <GameButton
            variant="blue"
            size="sm"
            className="mm-btn--reddit"
            onClick={() => handleOpenExternal(links.redditUrl, 'Reddit')}
          >
            <RedditIcon />
            <span>{t('news.communityLinks.reddit')}</span>
          </GameButton>
        </div>

        <div className="mm-twocol">
          {featureFlags.redeemCodesEnabled && (
            <GameButton
              variant="gold"
              size="sm"
              data-testid="open-redeem-modal"
              onClick={() => {
                setRedeemError(null);
                setRedeemedReward(null);
                setRedeemCodeInput('');
                setRedeemOpen(true);
              }}
            >
              <RedeemTicketIcon />
              <span>{t('news.communityLinks.redeemCode')}</span>
            </GameButton>
          )}
          {featureFlags.bugReportsEnabled && (
            <GameButton
              variant="blue"
              size="sm"
              data-testid="open-feedback-modal"
              onClick={() => {
                setFeedbackError(null);
                setFeedbackReceipt(null);
                setFeedbackOpen(true);
              }}
            >
              <FeedbackBugIcon />
              <span>{t('news.communityLinks.bugFeedback')}</span>
            </GameButton>
          )}
        </div>
      </div>

      {/* Modal: Announcement Reader */}
      <GameModal
        open={Boolean(readerId)}
        title={detailQuery.data?.title ?? t('news.heading')}
        closeLabel={t('common.close')}
        onClose={() => setReaderId(null)}
      >
        {detailQuery.isLoading ? (
          <div className="mm-skeleton" style={{ height: 180 }} />
        ) : detailQuery.isError ? (
          <div className="mm-inline-error">
            <span>{t('common.errorTitle')}</span>
            <GameButton variant="gold" size="sm" onClick={() => void detailQuery.refetch()}>
              {t('common.errorRetry')}
            </GameButton>
          </div>
        ) : detailQuery.data ? (
          <>
            <div className="mm-hero-media" style={{ borderRadius: 12 }}>
              <GamePicture
                src={detailQuery.data.heroImageUrl}
                webpSrc={detailQuery.data.heroWebpUrl}
                avifSrc={detailQuery.data.heroAvifUrl}
                alt={detailQuery.data.title}
              />
            </div>
            <div className="mm-row mm-between">
              <span className="mm-badge mm-badge--gold">{detailQuery.data.category}</span>
              <span className="mm-muted">
                {formatLocalizedDate(detailQuery.data.publishedAt, locale)}
              </span>
            </div>
            <div className="mm-stack">{renderSafeParagraphs(detailQuery.data.bodyMarkdown)}</div>
            <GameButton
              variant={readerFromArchive ? 'blue' : 'gold'}
              onClick={() => {
                setReaderId(null);
                if (readerFromArchive) setArchiveOpen(true);
              }}
            >
              {readerFromArchive ? t('news.backToArchive') : t('common.continue')}
            </GameButton>
          </>
        ) : null}
      </GameModal>

      {/* Modal: News Archive */}
      <GameModal
        open={archiveOpen}
        title={t('news.archive')}
        closeLabel={t('common.close')}
        onClose={() => setArchiveOpen(false)}
      >
        {(newsQuery.data?.items ?? []).length === 0 ? (
          <p className="mm-muted">{t('news.archiveEmpty')}</p>
        ) : (
          <div className="mm-stack">
            {(newsQuery.data?.items ?? []).map((item) => {
              const unread = unreadAnnouncementIds.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className="mm-archive-row"
                  onClick={() => openAnnouncement(item.id, true)}
                >
                  <div className="mm-row" style={{ gap: 9, minWidth: 0 }}>
                    <div className="mm-archive-thumb">
                      <GamePicture
                        src={item.heroImageUrl}
                        webpSrc={item.heroWebpUrl}
                        avifSrc={item.heroAvifUrl}
                        alt=""
                        width={62}
                        height={35}
                      />
                    </div>
                    <div className="mm-stack" style={{ gap: 2, minWidth: 0 }}>
                      <span className="mm-row" style={{ gap: 6 }}>
                        {unread && <span className="mm-unread-dot" aria-hidden="true" />}
                        <span style={{ fontWeight: 900, textAlign: 'start' }}>{item.title}</span>
                      </span>
                      <span className="mm-muted">
                        {formatLocalizedDate(item.publishedAt, locale)}
                      </span>
                    </div>
                  </div>
                  <ChevronIcon direction="right" />
                </button>
              );
            })}
          </div>
        )}
      </GameModal>

      {/* Modal: Character Picker */}
      <GameModal
        open={Boolean(pickerMode)}
        title={
          pickerMode === 'buff'
            ? t('news.balance.pickerTitleBuff')
            : t('news.balance.pickerTitleNerf')
        }
        closeLabel={t('common.close')}
        onClose={() => setPickerMode(null)}
      >
        <div className="mm-twocol">
          <GameButton
            variant={pickerRole === 'Myth' ? 'gold' : 'blue'}
            size="sm"
            data-testid="roster-tab-myths"
            onClick={() => setPickerRole('Myth')}
          >
            <MythsHelmetIcon />
            <span>{t('news.balance.tabMyths')}</span>
          </GameButton>
          <GameButton
            variant={pickerRole === 'Champion' ? 'gold' : 'blue'}
            size="sm"
            data-testid="roster-tab-champions"
            onClick={() => setPickerRole('Champion')}
          >
            <ChampionsCrownIcon />
            <span>{t('news.balance.tabChampions')}</span>
          </GameButton>
        </div>

        <input
          type="search"
          className="mm-picker-search"
          value={pickerSearch}
          onChange={(e) => setPickerSearch(e.target.value)}
          placeholder={t('news.balance.pickerSearchPlaceholder')}
          aria-label={t('news.balance.pickerSearchPlaceholder')}
          maxLength={32}
        />

        <div className="mm-roster-grid">
          {rosterFiltered.map((char, idx) => {
            const oppositeId = pickerMode === 'buff' ? selectedNerfId : selectedBuffId;
            const disabled = char.id === oppositeId;
            const isSelected = pickerCandidateId === char.id;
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
                  setPickerCandidateId(char.id);
                }}
              >
                <div className="mm-roster-thumb">
                  <GamePicture
                    src={char.portraitUrl}
                    webpSrc={char.portraitWebpUrl}
                    avifSrc={char.portraitAvifUrl}
                    alt={char.name}
                    width={58}
                    height={58}
                    fit="contain"
                    eager={idx < 12}
                  />
                </div>
                <span style={{ fontWeight: 900, fontSize: 12 }}>{char.name}</span>
                <span className="mm-roster-origin">
                  {disabled ? t('news.balance.alreadyAssignedOther') : char.mythology}
                </span>
              </button>
            );
          })}
        </div>

        <GameButton
          variant="gold"
          fullWidth
          data-testid="confirm-character-pick"
          disabled={!pickerCandidateId}
          onClick={() => {
            if (pickerMode === 'buff') setSelectedBuffId(pickerCandidateId);
            if (pickerMode === 'nerf') setSelectedNerfId(pickerCandidateId);
            setPickerMode(null);
          }}
        >
          {t('news.balance.confirmSelection')}
        </GameButton>
      </GameModal>

      {/* Modal: Voting Results Archive (Completed Past Months Only) */}
      <GameModal
        open={reportsOpen}
        title={
          currentReport ? currentReport.monthLabel.toUpperCase() : t('news.balance.archiveTitle')
        }
        closeLabel={t('common.close')}
        onClose={() => {
          setReportsOpen(false);
          setSelectedReportMonth(null);
        }}
      >
        {reportsQuery.isLoading ? (
          <div className="mm-skeleton" style={{ height: 140 }} />
        ) : reportsQuery.isError ? (
          <div className="mm-inline-error">
            <span>{t('common.errorTitle')}</span>
            <GameButton variant="gold" size="sm" onClick={() => void reportsQuery.refetch()}>
              {t('common.errorRetry')}
            </GameButton>
          </div>
        ) : currentReport ? (
          <div className="mm-stack">
            <span className="mm-muted">
              {t('news.balance.archiveSubtitle')} · {currentReport.participationTier}
            </span>
            <div className="mm-twocol">
              <div className="mm-stack">
                <h3 style={{ fontFamily: 'var(--mm-font-display)', color: '#167a29', fontSize: 16 }}>
                  ↑ {t('news.balance.topBuffs')}
                </h3>
                {currentReport.topBuffs.map((entry) => {
                  const char = characterMap.get(entry.characterId);
                  return (
                    <div key={entry.characterId} className="mm-stack" style={{ gap: 4 }}>
                      <div className="mm-row mm-between" style={{ fontSize: 12.5, fontWeight: 800 }}>
                        <span className="mm-row" style={{ gap: 6, minWidth: 0 }}>
                          {char && (
                            <span className="mm-report-avatar">
                              <GamePicture
                                src={char.portraitUrl}
                                webpSrc={char.portraitWebpUrl}
                                avifSrc={char.portraitAvifUrl}
                                alt=""
                                width={28}
                                height={28}
                                fit="contain"
                              />
                            </span>
                          )}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {entry.characterName}
                          </span>
                        </span>
                        <span>{entry.sharePercent}%</span>
                      </div>
                      <div className="mm-poll-bar-track">
                        <span
                          className="mm-poll-bar-fill"
                          style={{
                            width: `${entry.sharePercent}%`,
                            background: 'linear-gradient(90deg, #4ec464, #87f09a)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mm-stack">
                <h3 style={{ fontFamily: 'var(--mm-font-display)', color: '#c62828', fontSize: 16 }}>
                  ↓ {t('news.balance.topNerfs')}
                </h3>
                {currentReport.topNerfs.map((entry) => {
                  const char = characterMap.get(entry.characterId);
                  return (
                    <div key={entry.characterId} className="mm-stack" style={{ gap: 4 }}>
                      <div className="mm-row mm-between" style={{ fontSize: 12.5, fontWeight: 800 }}>
                        <span className="mm-row" style={{ gap: 6, minWidth: 0 }}>
                          {char && (
                            <span className="mm-report-avatar">
                              <GamePicture
                                src={char.portraitUrl}
                                webpSrc={char.portraitWebpUrl}
                                avifSrc={char.portraitAvifUrl}
                                alt=""
                                width={28}
                                height={28}
                                fit="contain"
                              />
                            </span>
                          )}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {entry.characterName}
                          </span>
                        </span>
                        <span>{entry.sharePercent}%</span>
                      </div>
                      <div className="mm-poll-bar-track">
                        <span
                          className="mm-poll-bar-fill"
                          style={{
                            width: `${entry.sharePercent}%`,
                            background: 'linear-gradient(90deg, #ef5d65, #ff969b)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {currentReport.developerSummary && (
              <p className="mm-muted" style={{ lineHeight: 1.45 }}>
                {currentReport.developerSummary}
              </p>
            )}
            <GameButton variant="blue" onClick={() => setSelectedReportMonth(null)}>
              {t('news.backToArchive')}
            </GameButton>
          </div>
        ) : (reportsQuery.data?.reports ?? []).length === 0 ? (
          <p className="mm-muted">{t('news.balance.archiveEmpty')}</p>
        ) : (
          <div className="mm-stack">
            {(reportsQuery.data?.reports ?? []).map((rep) => (
              <button
                key={rep.id}
                type="button"
                className="mm-archive-row"
                data-testid={`report-item-${rep.monthKey}`}
                onClick={() => setSelectedReportMonth(rep.monthKey)}
              >
                <span>{rep.monthLabel}</span>
                <ChevronIcon direction="right" />
              </button>
            ))}
          </div>
        )}
      </GameModal>

      {/* Modal: Poll Results Archive */}
      <GameModal
        open={pollArchiveOpen}
        title={t('news.poll.archiveTitle')}
        closeLabel={t('common.close')}
        onClose={() => setPollArchiveOpen(false)}
      >
        {pollArchiveQuery.isLoading ? (
          <div className="mm-skeleton" style={{ height: 120 }} />
        ) : pollArchiveQuery.isError ? (
          <div className="mm-inline-error">
            <span>{t('common.errorTitle')}</span>
            <GameButton variant="gold" size="sm" onClick={() => void pollArchiveQuery.refetch()}>
              {t('common.errorRetry')}
            </GameButton>
          </div>
        ) : (pollArchiveQuery.data?.polls ?? []).length === 0 ? (
          <p className="mm-muted">{t('news.poll.archiveEmpty')}</p>
        ) : (
          <div className="mm-stack">
            {(pollArchiveQuery.data?.polls ?? []).map((ap) => (
              <GamePanel key={ap.id} variant="cream">
                <strong style={{ fontSize: 14, color: 'var(--mm-cream-ink)' }}>{ap.question}</strong>
                <div className="mm-stack">
                  {ap.options.map((o) => (
                    <div key={o.id} className="mm-stack" style={{ gap: 4 }}>
                      <div className="mm-row mm-between" style={{ fontSize: 13, fontWeight: 800 }}>
                        <span>{o.label}</span>
                        <span>{o.percentage}%</span>
                      </div>
                      <div className="mm-poll-bar-track">
                        <span className="mm-poll-bar-fill" style={{ width: `${o.percentage}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </GamePanel>
            ))}
          </div>
        )}
      </GameModal>

      {/* Modal: Redeem Code */}
      <GameModal
        open={redeemOpen}
        title={t('news.redeem.title')}
        closeLabel={t('common.close')}
        onClose={() => setRedeemOpen(false)}
      >
        {redeemedReward ? (
          <div className="mm-stack" style={{ width: '100%', justifyItems: 'center', gap: 8 }}>
            <h3
              style={{
                fontFamily: 'var(--mm-font-display)',
                color: '#167a29',
                fontSize: 20,
                letterSpacing: '0.02em',
                margin: 0,
                textAlign: 'center',
              }}
            >
              ✓ {t('news.redeem.successTitle')}
            </h3>
            <RewardShowcase
              rewardType={redeemedReward.rewardType}
              rewardLabel={redeemedReward.label}
              iconUrl={
                redeemedReward.rewardType === 'moondust'
                  ? '/assets/reward_moondust.png'
                  : redeemedReward.rewardType === 'myth_box'
                    ? '/assets/box_olympus.png'
                    : '/assets/reward_gold.png'
              }
              receiptId={redeemedReward.receiptId}
              reducedMotion={reducedMotion}
              appPaused={appPaused}
              continueLabel={t('common.continue')}
              tapOpenLabel={t('events.tapToOpen')}
              tapAgainLabel={t('events.tapAgain')}
              oneMoreLabel={t('events.oneMore')}
              onContinue={() => setRedeemOpen(false)}
            />
          </div>
        ) : (
          <form
            className="mm-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (redeemCodeInput.trim() && !redeemMutation.isPending) {
                void handleRedeem();
              }
            }}
          >
            {redeemError && (
              <div className="mm-inline-error" role="alert" data-testid="redeem-error-banner">
                <span>{redeemError}</span>
              </div>
            )}
            <label className="mm-field">
              <span>{t('news.redeem.label')}</span>
              <input
                className="mm-input"
                data-testid="redeem-code-input"
                value={redeemCodeInput}
                onChange={(e) => {
                  setRedeemCodeInput(e.target.value);
                  if (redeemError) setRedeemError(null);
                }}
                placeholder={t('news.redeem.placeholder')}
                maxLength={40}
              />
            </label>
            <GameButton
              type="submit"
              variant="gold"
              fullWidth
              data-testid="submit-redeem-code"
              disabled={!redeemCodeInput.trim() || redeemMutation.isPending}
            >
              {t('news.redeem.submit')}
            </GameButton>
          </form>
        )}
      </GameModal>

      {/* Modal: Bug & Feedback */}
      <GameModal
        open={feedbackOpen}
        title={t('news.feedback.title')}
        closeLabel={t('common.close')}
        onClose={() => setFeedbackOpen(false)}
      >
        {feedbackReceipt ? (
          <div className="mm-stack" style={{ textAlign: 'center' }}>
            <h3 style={{ fontFamily: 'var(--mm-font-display)', color: '#167a29', fontSize: 21 }}>
              ✓ {t('news.feedback.successTitle')}
            </h3>
            <div className="mm-timer-box">
              <small>{t('news.feedback.referenceLabel')}</small>
              <strong data-testid="feedback-reference-id">{feedbackReceipt}</strong>
            </div>
            <p className="mm-muted">{t('news.feedback.successNote')}</p>
            <GameButton variant="gold" fullWidth onClick={() => setFeedbackOpen(false)}>
              {t('common.continue')}
            </GameButton>
          </div>
        ) : (
          <form
            className="mm-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                feedbackSubject.trim().length >= 3 &&
                feedbackDescription.trim().length >= 10 &&
                !feedbackMutation.isPending
              ) {
                void handleFeedback();
              }
            }}
          >
            {feedbackError && (
              <div className="mm-inline-error" role="alert" data-testid="feedback-error-banner">
                <span>{feedbackError}</span>
              </div>
            )}
            <label className="mm-field">
              <span>{t('news.feedback.categoryLabel')}</span>
              <select
                className="mm-select"
                value={feedbackCategory}
                onChange={(e) => setFeedbackCategory(e.target.value as FeedbackCategory)}
              >
                <option value="bug">{t('news.feedback.categories.bug')}</option>
                <option value="feedback">{t('news.feedback.categories.feedback')}</option>
                <option value="localization">{t('news.feedback.categories.localization')}</option>
                <option value="account">{t('news.feedback.categories.account')}</option>
              </select>
            </label>
            <label className="mm-field">
              <span>{t('news.feedback.subjectLabel')}</span>
              <input
                className="mm-input"
                data-testid="feedback-subject-input"
                value={feedbackSubject}
                onChange={(e) => {
                  setFeedbackSubject(e.target.value);
                  if (feedbackError) setFeedbackError(null);
                }}
                placeholder={t('news.feedback.subjectPlaceholder')}
                maxLength={120}
              />
            </label>
            <label className="mm-field">
              <span>{t('news.feedback.descriptionLabel')}</span>
              <textarea
                className="mm-textarea"
                data-testid="feedback-description-input"
                value={feedbackDescription}
                onChange={(e) => {
                  setFeedbackDescription(e.target.value);
                  if (feedbackError) setFeedbackError(null);
                }}
                placeholder={t('news.feedback.descriptionPlaceholder')}
                maxLength={2000}
              />
            </label>
            <GameButton
              type="submit"
              variant="gold"
              fullWidth
              data-testid="submit-feedback-btn"
              disabled={
                feedbackSubject.trim().length < 3 ||
                feedbackDescription.trim().length < 10 ||
                feedbackMutation.isPending
              }
            >
              {t('news.feedback.submit')}
            </GameButton>
          </form>
        )}
      </GameModal>
    </div>
  );
}
