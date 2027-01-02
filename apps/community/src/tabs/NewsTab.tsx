import type {
  Character,
  FeedbackCategory,
  FeatureFlags,
  RedeemCodeResponse,
  SocialLinks,
  SupportedLocale,
} from '@minimyths/contracts';
import {
  formatCountdownDuration,
  formatLocalizedNumber,
  isRtlLocale,
  useTranslation,
} from '@minimyths/localization';
import {
  ArchiveIcon,
  BalanceScaleIcon,
  ChevronIcon,
  DiscordIcon,
  FeedbackBugIcon,
  GameButton,
  GameModal,
  GamePanel,
  GamePicture,
  RedditIcon,
  RedeemTicketIcon,
  sfxPlayer,
  YouTubeIcon,
} from '@minimyths/ui';
import { unityBridge } from '@minimyths/unity-bridge';
import { useEffect, useMemo, useState } from 'react';
import { communityHooks, useToast } from '../context/CommunityContext.js';
import { useCommunityNavigation } from '../context/NavigationContext.js';
import { EnvironmentDivider } from '../components/EnvironmentDivider.js';
import { PhysicalCarousel } from '../components/PhysicalCarousel.js';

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
}: NewsTabProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const nav = useCommunityNavigation();
  const rtl = isRtlLocale(locale);

  const newsQuery = communityHooks.useNewsQuery(locale);
  const rosterQuery = communityHooks.useRosterQuery();
  const balanceQuery = communityHooks.useBalanceVoteStatusQuery();
  const pollQuery = communityHooks.useActivePollQuery();

  const [slideIndex, setSlideIndex] = useState(0);
  const [selectedBuffId, setSelectedBuffId] = useState<string>('');
  const [selectedNerfId, setSelectedNerfId] = useState<string>('');
  const [selectedPollOption, setSelectedPollOption] = useState<string>('');

  const [redeemOpen, setRedeemOpen] = useState(false);
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [redeemReceipt, setRedeemReceipt] = useState<RedeemCodeResponse | null>(null);

  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState<FeedbackCategory>('bug');
  const [feedbackSubject, setFeedbackSubject] = useState('');
  const [feedbackDescription, setFeedbackDescription] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackReceipt, setFeedbackReceipt] = useState<string | null>(null);

  const [secondsToReset, setSecondsToReset] = useState<number>(0);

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

  const characterMap = useMemo(() => {
    const map = new Map<string, Character>();
    for (const ch of rosterQuery.data?.characters ?? []) {
      map.set(ch.id, ch);
    }
    return map;
  }, [rosterQuery.data]);

  const voteStatus = balanceQuery.data;
  const buffChar = characterMap.get(voteStatus?.todayVote?.buffCharacterId ?? selectedBuffId);
  const nerfChar = characterMap.get(voteStatus?.todayVote?.nerfCharacterId ?? selectedNerfId);

  const openAnnouncement = (id: string) => {
    if (authenticated) {
      markReadMutation.mutate({ targetType: 'announcement', targetId: id });
    }
    analyticsMutation.mutate({ eventName: 'announcement_opened', tab: 'news', metadata: { id } });
    nav.openArticle(id);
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
    sfxPlayer.play('modal_open');
    nav.openCharacterPicker({
      mode,
      initialCharId: mode === 'buff' ? selectedBuffId : selectedNerfId,
      oppositeCharId: mode === 'buff' ? selectedNerfId : selectedBuffId,
      onConfirm: (charId) => {
        if (mode === 'buff') setSelectedBuffId(charId);
        else setSelectedNerfId(charId);
      },
    });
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
      sfxPlayer.play(res.rewardType === 'myth_box' ? 'tab_switch' : 'reward_claim');
      analyticsMutation.mutate({ eventName: 'redeem_attempted', tab: 'news', metadata: { success: true } });
      const sentToUnity = unityBridge.send('presentReward', {
        receiptId: res.receiptId,
        rewardType: res.rewardType,
        rewardAmount: res.rewardAmount,
        rewardLabel: res.rewardLabel,
      });
      if (sentToUnity.sent) {
        setRedeemReceipt(res);
      } else {
        setRedeemOpen(false);
        nav.openRewardOpening({
          rewardType: res.rewardType,
          rewardLabel: res.rewardLabel,
          rewardAmount: res.rewardAmount,
          iconUrl:
            res.rewardType === 'moondust'
              ? '/assets/reward_moondust.png'
              : res.rewardType === 'myth_box'
                ? `/assets/box_${res.boxTier ?? 'olympus'}.png`
                : '/assets/reward_gold.png',
          receiptId: res.receiptId,
          ...(res.boxTier ? { boxTier: res.boxTier } : {}),
          ...(res.rewardItems ? { rewardItems: res.rewardItems } : {}),
        });
      }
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
      analyticsMutation.mutate({
        eventName: 'feedback_submitted',
        tab: 'news',
        metadata: { category: feedbackCategory },
      });
    } catch (err) {
      sfxPlayer.play('error_buzz');
      const msg = err instanceof Error ? err.message : 'Unable to submit feedback';
      setFeedbackError(msg);
      showToast(msg, 'error');
    }
  };

  return (
    <div className="mm-tab-stage mm-env-stage--archives">
      {/* Divine Archives Environmental Plinth (non-heading role keeps top-of-feed clean & distinct) */}
      <EnvironmentDivider
        env="news"
        kicker={t('environments.news')}
        crestSrc="/assets/crest_archives.png"
        crestWebp="/assets/crest_archives.webp"
        crestAvif="/assets/crest_archives.avif"
        omitHeadingRole
      />

      {/* Physical Sliding Official News Carousel */}
      {newsQuery.isLoading ? (
        <div className="mm-panel mm-panel--hero">
          <div className="mm-skeleton" style={{ height: 220 }} />
        </div>
      ) : carouselItems.length > 0 ? (
        <GamePanel variant="hero" className="mm-reveal-block is-revealed">
          <PhysicalCarousel
            items={carouselItems}
            activeIndex={slideIndex}
            onIndexChange={setSlideIndex}
            getKey={(item) => item.id}
            getLabel={(item) => item.title}
            rtl={rtl}
            reducedMotion={reducedMotion}
            prevLabel={t('news.prevSlide')}
            nextLabel={t('news.nextSlide')}
            ariaLabel="News slides"
            viewportClassName="mm-hero-media"
            peekPx={0}
            renderSlide={(slide) => (
              <div
                className="mm-hero-slide-media"
                style={{ backgroundColor: slide.heroAccent }}
              >
                <GamePicture
                  src={slide.heroImageUrl}
                  webpSrc={slide.heroWebpUrl}
                  avifSrc={slide.heroAvifUrl}
                  alt={slide.title}
                  eager
                />
                <div className="mm-hero-scrim" />
                {slide.pinned && (
                  <span className="mm-badge mm-badge--gold mm-hero-ribbon">
                    ★ {t('news.pinned')}
                  </span>
                )}
              </div>
            )}
            renderFooter={(activeSlide, _idx, dots) => (
              <div className="mm-hero-body">
                <h3 className="mm-display mm-hero-title">{activeSlide.title}</h3>
                <p className="mm-muted">{activeSlide.summary}</p>
                <div className="mm-row mm-between" style={{ gap: 8 }}>
                  <div>{dots}</div>
                  <GameButton
                    variant="gold"
                    size="sm"
                    onClick={() => openAnnouncement(activeSlide.id)}
                  >
                    {t('news.readMore')}
                  </GameButton>
                </div>
              </div>
            )}
          />
        </GamePanel>
      ) : null}

      <button
        type="button"
        className="mm-archive-row mm-reveal-block"
        data-testid="open-news-archive"
        onClick={() => {
          sfxPlayer.play('modal_open');
          nav.openNewsArchive();
        }}
      >
        <span className="mm-row">
          <ArchiveIcon />
          <span>{t('news.archive')}</span>
        </span>
        <ChevronIcon direction={rtl ? 'left' : 'right'} />
      </button>

      {/* Daily Buff or Nerf Balance Chamber */}
      {featureFlags.balanceVotingEnabled && (
        <GamePanel variant="cream" className="mm-panel--chamber mm-reveal-block">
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

          {/* Strict Rule: Only Voting Results Archive button — NO locked current-month panel */}
          <button
            type="button"
            className="mm-archive-row"
            data-testid="open-balance-reports"
            onClick={() => {
              sfxPlayer.play('modal_open');
              nav.openBalanceReports(null);
            }}
          >
            <span className="mm-row">
              <ArchiveIcon />
              <span>{t('news.balance.archiveButton')}</span>
            </span>
            <ChevronIcon direction={rtl ? 'left' : 'right'} />
          </button>
        </GamePanel>
      )}

      {/* General Community Poll */}
      {featureFlags.pollsEnabled && (
        <GamePanel variant="cream" className="mm-reveal-block">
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
              <p className="mm-poll-question" dir="auto">
                {activePoll.question}
              </p>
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
            onClick={() => {
              sfxPlayer.play('modal_open');
              nav.openPollArchive();
            }}
          >
            <span className="mm-row">
              <ArchiveIcon />
              <span>{t('news.poll.archiveButton')}</span>
            </span>
            <ChevronIcon direction={rtl ? 'left' : 'right'} />
          </button>
        </GamePanel>
      )}

      {/* Community Social Hubs & Support Utilities */}
      <div className="mm-stack mm-reveal-block" style={{ gap: 8 }}>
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
              variant="inset"
              size="sm"
              data-testid="open-redeem-modal"
              onClick={() => {
                setRedeemError(null);
                setRedeemCodeInput('');
                setRedeemReceipt(null);
                setRedeemOpen(true);
              }}
            >
              <RedeemTicketIcon />
              <span>{t('news.communityLinks.redeemCode')}</span>
            </GameButton>
          )}
          {featureFlags.bugReportsEnabled && (
            <GameButton
              variant="inset"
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

      {/* Compact Modal: Redeem Code (Reward opening launches full-screen stage!) */}
      <GameModal
        open={redeemOpen}
        title={t('news.redeem.title')}
        closeLabel={t('common.close')}
        onClose={() => setRedeemOpen(false)}
      >
        {redeemReceipt ? (
          <div className="mm-stack" style={{ textAlign: 'center', alignItems: 'center' }}>
            <GamePicture
              src={
                redeemReceipt.rewardType === 'moondust'
                  ? '/assets/reward_moondust.png'
                  : redeemReceipt.rewardType === 'myth_box'
                    ? `/assets/box_${redeemReceipt.boxTier ?? 'olympus'}.png`
                    : '/assets/reward_gold.png'
              }
              alt={redeemReceipt.rewardLabel}
              className="mm-reward-float-img"
              width={84}
              height={84}
              fit="contain"
            />
            <h3 style={{ fontFamily: 'var(--mm-font-display)', color: '#167a29', fontSize: 22 }}>
              {t('news.redeem.successTitle')}
            </h3>
            <strong style={{ fontSize: 17, color: 'var(--mm-ink-strong)' }}>
              {redeemReceipt.rewardLabel}
            </strong>
            <p className="mm-muted">{t('news.redeem.successDetail')}</p>
            <GameButton variant="gold" fullWidth onClick={() => setRedeemOpen(false)}>
              {t('common.continue')}
            </GameButton>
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
                autoFocus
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

      {/* Keyboard-aware Modal: Bug & Feedback */}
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
