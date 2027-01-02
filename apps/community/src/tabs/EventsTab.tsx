import type { CommunityMilestone, WeeklyEvent } from '@minimyths/contracts';
import {
  formatCountdownDuration,
  formatLocalizedDateRange,
  formatLocalizedNumber,
  isRtlLocale,
  useTranslation,
} from '@minimyths/localization';
import {
  ArchiveIcon,
  ChevronIcon,
  GameButton,
  GameModal,
  GamePanel,
  GamePicture,
  LockIcon,
  sfxPlayer,
} from '@minimyths/ui';
import { unityBridge } from '@minimyths/unity-bridge';
import { useEffect, useState } from 'react';
import { EnvironmentDivider } from '../components/EnvironmentDivider.js';
import { communityHooks, useToast } from '../context/CommunityContext.js';
import { useCommunityNavigation } from '../context/NavigationContext.js';

export interface EventsTabProps {
  locale: string;
  reducedMotion: boolean;
  appPaused: boolean;
}

export function EventsTab({ locale }: EventsTabProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const nav = useCommunityNavigation();
  const rtl = isRtlLocale(locale);

  const eventQuery = communityHooks.useSeasonalEventQuery();
  const contribQuery = communityHooks.usePlayerContributionQuery();
  const calendarQuery = communityHooks.useWeeklyCalendarQuery();
  const claimMutation = communityHooks.useClaimMilestoneMutation();
  const analyticsMutation = communityHooks.useAnalyticsEventMutation();

  const [eligibilityOpen, setEligibilityOpen] = useState(false);
  const [bonusOpen, setBonusOpen] = useState(false);
  const [selectedMilestone, setSelectedMilestone] = useState<CommunityMilestone | null>(null);
  const [homeFallbackWeek, setHomeFallbackWeek] = useState<WeeklyEvent | null>(null);

  const [seasonSecondsLeft, setSeasonSecondsLeft] = useState(0);

  const ev = eventQuery.data?.event;
  useEffect(() => {
    if (!ev) return;
    const targetIso = ev.status === 'grace_period' ? ev.claimGraceEndsAt : ev.endsAt;
    const diff = Math.max(0, Math.floor((new Date(targetIso).getTime() - new Date(ev.serverNow).getTime()) / 1000));
    setSeasonSecondsLeft(diff);
  }, [ev]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSeasonSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleClaimMilestone = async (milestone: CommunityMilestone) => {
    if (!ev || claimMutation.isPending) return;
    try {
      const res = await claimMutation.mutateAsync({
        milestoneId: milestone.id,
        idempotencyKey: `claim:${ev.id}:${milestone.id}`,
      });
      sfxPlayer.play(milestone.rewardType === 'myth_box' ? 'tab_switch' : 'reward_claim');
      analyticsMutation.mutate({
        eventName: 'milestone_claimed',
        tab: 'events',
        metadata: { milestoneId: milestone.id },
      });

      const sentToUnity = unityBridge.send('presentReward', {
        receiptId: res.receiptId,
        milestoneId: milestone.id,
        rewardType: res.rewardType,
        rewardAmount: res.rewardAmount,
        rewardLabel: res.rewardLabel,
      });

      setSelectedMilestone(null);
      setBonusOpen(false);
      if (!sentToUnity.sent) {
        nav.openRewardOpening({
          rewardType: res.rewardType,
          rewardLabel: res.rewardLabel || milestone.title,
          rewardAmount: res.rewardAmount,
          iconUrl: milestone.iconUrl,
          receiptId: res.receiptId,
          ...(res.boxTier ? { boxTier: res.boxTier } : {}),
          ...(res.rewardItems ? { rewardItems: res.rewardItems } : {}),
        });
      }
    } catch (err) {
      sfxPlayer.play('error_buzz');
      showToast(err instanceof Error ? err.message : 'Unable to claim reward', 'error');
    }
  };

  const handleGoToHomeEvent = (week: WeeklyEvent) => {
    analyticsMutation.mutate({
      eventName: 'weekly_home_navigated',
      tab: 'events',
      metadata: { weeklyEventId: week.id },
    });
    const res = unityBridge.send('navigateHomeEvent', week.homeDeepLinkPayload);
    if (!res.sent) {
      setHomeFallbackWeek(week);
    }
  };

  const milestones = ev?.milestones ?? [];
  const primaryMilestones = milestones.filter((m) => !m.isBonus);
  const bonusMilestones = milestones.filter((m) => m.isBonus);

  const contributionCount = contribQuery.data?.contributionCount ?? 0;
  const minimumRequired = contribQuery.data?.minimumRequired ?? ev?.minimumContribution ?? 5;
  const isEligible = contribQuery.data?.isEligible ?? false;

  const describeMilestoneState = (m: CommunityMilestone) => {
    if (m.status === 'claimed') return t('events.rewardClaimedReason');
    if (m.status === 'expired') return t('events.rewardExpiredReason');
    if (m.status === 'locked_ineligible') {
      return t('events.rewardIneligibleReason', {
        remaining: Math.max(0, minimumRequired - contributionCount),
      });
    }
    if (m.status === 'locked_progress' && ev) {
      return t('events.rewardLockedReason', {
        target: formatLocalizedNumber(m.targetCount, locale),
        remaining: formatLocalizedNumber(Math.max(0, m.targetCount - ev.globalProgress), locale),
      });
    }
    return t('events.eligible');
  };

  return (
    <div className="mm-tab-stage mm-env-stage--arena">
      {/* Olympian Arena Dimensional Header */}
      <EnvironmentDivider
        env="events"
        kicker={t('environments.events')}
        title={t('tabs.events')}
        crestSrc="/assets/crest_arena.png"
        crestWebp="/assets/crest_arena.webp"
        crestAvif="/assets/crest_arena.avif"
      />

      {eventQuery.isLoading ? (
        <div className="mm-panel mm-panel--hero">
          <div className="mm-skeleton" style={{ height: 270 }} />
        </div>
      ) : eventQuery.isError && !ev ? (
        <GamePanel variant="cream">
          <div className="mm-stack" style={{ textAlign: 'center', paddingBlock: 12 }}>
            <h2 className="mm-display mm-section-title" style={{ justifyContent: 'center' }}>
              {t('common.errorTitle')}
            </h2>
            <GameButton variant="gold" onClick={() => void eventQuery.refetch()}>
              {t('common.errorRetry')}
            </GameButton>
          </div>
        </GamePanel>
      ) : ev ? (
        <GamePanel variant="hero" className="mm-reveal-block">
          <div className="mm-hero-media">
            <GamePicture src={ev.bannerUrl} alt={ev.title} />
            <div className="mm-hero-scrim" />
            <span className="mm-badge mm-badge--gold mm-hero-ribbon">
              {ev.seasonName}
            </span>
            <span className="mm-badge mm-badge--dark mm-hero-counter">
              ◷ {formatCountdownDuration(seasonSecondsLeft)}
            </span>
          </div>

          <div
            className="mm-hero-body mm-panel--cream"
            style={{ gap: 9, padding: '11px 12px', border: 0, borderRadius: 0, boxShadow: 'none' }}
          >
            <div style={{ textAlign: 'center', display: 'grid', gap: 3 }}>
              <h2 className="mm-display mm-section-title" style={{ justifyContent: 'center', fontSize: 20 }}>
                {ev.title}
              </h2>
              <p className="mm-muted">{ev.description}</p>
              {ev.status === 'grace_period' && (
                <span className="mm-badge mm-badge--gold" style={{ justifySelf: 'center' }}>
                  {t('events.gracePeriodBanner', { time: formatCountdownDuration(seasonSecondsLeft) })}
                </span>
              )}
            </div>

            <div className="mm-goal-counter">
              <div className="mm-goal-numbers">
                <strong>{formatLocalizedNumber(ev.globalProgress, locale)}</strong>
                <span> / {formatLocalizedNumber(ev.targetCount, locale)}</span>
              </div>
            </div>

            {/* Mathematically Positioned Milestone Track */}
            <div className="mm-milestone-track">
              <div className="mm-milestone-rail">
                <div
                  className="mm-milestone-fill"
                  style={{ width: `${Math.min(100, (ev.globalProgress / ev.targetCount) * 100)}%` }}
                />
              </div>
              {primaryMilestones.map((m) => {
                const leftPct = Math.min(100, (m.targetCount / ev.targetCount) * 100);
                const reached = ev.globalProgress >= m.targetCount;
                return (
                  <span
                    key={m.id}
                    className={`mm-milestone-pin ${reached ? 'is-reached' : ''}`}
                    style={{ insetInlineStart: `${leftPct}%` }}
                    title={`${formatLocalizedNumber(m.targetCount, locale)}`}
                  >
                    {reached ? '✓' : ''}
                  </span>
                );
              })}
            </div>

            {/* Primary Reward Milestones */}
            <div className="mm-reward-grid">
              {primaryMilestones.map((m) => {
                const stateClass =
                  m.status === 'claimable'
                    ? 'is-claimable'
                    : m.status === 'claimed'
                      ? 'is-claimed'
                      : m.status === 'locked_ineligible'
                        ? 'is-ineligible'
                        : m.status === 'expired'
                          ? 'is-expired'
                          : '';
                return (
                  <div
                    key={m.id}
                    data-testid={`milestone-card-${m.id}`}
                    className={`mm-reward-card ${stateClass}`}
                  >
                    <button
                      type="button"
                      className="mm-reward-card-hit"
                      onClick={() => {
                        sfxPlayer.play('modal_open');
                        setSelectedMilestone(m);
                      }}
                      aria-label={m.title}
                    >
                      <span className="mm-muted" style={{ fontSize: 11, fontWeight: 900 }}>
                        {formatLocalizedNumber(m.targetCount, locale, true)}
                      </span>
                      <div className={`mm-reward-icon ${m.rewardType === 'myth_box' ? 'is-box' : ''}`}>
                        <GamePicture
                          src={m.iconUrl}
                          alt={m.title}
                          width={m.rewardType === 'myth_box' ? 60 : 52}
                          height={m.rewardType === 'myth_box' ? 60 : 52}
                          fit="contain"
                        />
                      </div>
                      <strong className="mm-reward-title">{m.title}</strong>
                    </button>

                    <div className="mm-reward-footer">
                      {m.status === 'claimed' ? (
                        <span className="mm-claimed-tag">✓ {t('events.claimed')}</span>
                      ) : m.status === 'claimable' ? (
                        <GameButton
                          variant="gold"
                          size="sm"
                          fullWidth
                          soundKey={m.rewardType === 'myth_box' ? 'tab_switch' : 'reward_claim'}
                          data-testid={`claim-milestone-${m.id}`}
                          disabled={claimMutation.isPending}
                          onClick={() => void handleClaimMilestone(m)}
                        >
                          {t('events.claim')}
                        </GameButton>
                      ) : m.status === 'pending_reconciliation' ? (
                        <span style={{ color: '#b56002', fontWeight: 900, fontSize: 11 }}>
                          {t('events.pendingReconciliation')}
                        </span>
                      ) : m.status === 'expired' ? (
                        <span className="mm-muted" style={{ fontSize: 11, fontWeight: 800 }}>
                          {t('events.expired')}
                        </span>
                      ) : (
                        <span
                          className={`mm-locked-tag ${
                            m.status === 'locked_ineligible' ? 'mm-locked-tag--warn' : ''
                          }`}
                        >
                          <LockIcon />
                          <span>
                            {m.status === 'locked_ineligible'
                              ? t('events.lockedIneligible', { min: minimumRequired })
                              : t('events.lockedProgress')}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Player Contribution & Eligibility */}
            <button
              type="button"
              className="mm-contrib-bar"
              data-testid="open-eligibility-modal"
              onClick={() => {
                sfxPlayer.play('modal_open');
                setEligibilityOpen(true);
              }}
            >
              <div className="mm-row" style={{ gap: 9 }}>
                <img
                  src="/assets/icon_laurel.png?v=20261231c"
                  alt=""
                  width={28}
                  height={28}
                  style={{ objectFit: 'contain' }}
                />
                <div className="mm-stack" style={{ gap: 1 }}>
                  <span style={{ fontWeight: 900, fontSize: 14 }}>{t('events.yourContribution')}</span>
                  <span
                    style={{
                      fontSize: 12,
                      color: isEligible ? '#167a29' : '#c25400',
                      fontWeight: 900,
                    }}
                  >
                    {isEligible
                      ? `✓ ${t('events.eligible')}`
                      : t('events.notEligible', {
                          remaining: Math.max(0, minimumRequired - contributionCount),
                        })}
                  </span>
                </div>
              </div>
              <span className="mm-contrib-duels">
                {t('events.duelsUnit', { count: formatLocalizedNumber(contributionCount, locale) })} ⓘ
              </span>
            </button>

            {/* Conditional Bonus Milestones */}
            {ev.hasBonusMilestones && bonusMilestones[0] && (
              <button
                type="button"
                className="mm-archive-row"
                data-testid="open-bonus-milestone"
                onClick={() => {
                  sfxPlayer.play('modal_open');
                  setBonusOpen(true);
                }}
              >
                <span className="mm-row">
                  <ArchiveIcon />
                  <span>
                    {t('events.bonusBanner', {
                      target: formatLocalizedNumber(bonusMilestones[0].targetCount, locale),
                    })}
                  </span>
                </span>
                <ChevronIcon direction={rtl ? 'left' : 'right'} />
              </button>
            )}
          </div>
        </GamePanel>
      ) : null}

      {/* Weekly Event Calendar */}
      <div className="mm-section-heading mm-reveal-block">
        <h3 className="mm-display mm-section-title">{t('events.calendarHeading')}</h3>
      </div>

      <div className="mm-timeline mm-reveal-block">
        {(calendarQuery.data?.weeks ?? []).map((w) => (
          <div
            key={w.id}
            data-testid={`weekly-event-${w.weekNumber}`}
            className={`mm-week-row is-${w.status}`}
          >
            <div className="mm-week-rail">
              <small>{t('events.weekLabel', { num: w.weekNumber })}</small>
              <span className="mm-week-node" aria-hidden="true" />
              <span className="mm-week-line" />
            </div>

            <div className="mm-week-card">
              {w.status === 'live' && (
                <div className="mm-row mm-between" style={{ fontSize: 12, fontWeight: 900 }}>
                  <span className="mm-live-pill">● {t('common.liveNow')}</span>
                  {w.countdownSeconds !== null && (
                    <span style={{ color: '#9b5802', fontWeight: 900 }}>
                      {t('events.endsIn', { time: formatCountdownDuration(w.countdownSeconds) })}
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                className="mm-row mm-between"
                style={{ textAlign: 'start', width: '100%' }}
                onClick={() => {
                  sfxPlayer.play('modal_open');
                  nav.openWeeklyEvent(w);
                }}
              >
                <div className="mm-row mm-grow">
                  <div className="mm-week-icon">
                    <GamePicture src={w.iconUrl} alt={w.title} width={36} height={36} fit="contain" />
                  </div>
                  <div className="mm-stack" style={{ gap: 2 }}>
                    <strong style={{ fontSize: 14.5, color: 'var(--mm-cream-ink)' }}>{w.title}</strong>
                    <span className="mm-muted" style={{ fontSize: 11.5 }}>
                      {formatLocalizedDateRange(w.startsAt, w.endsAt, locale)}
                    </span>
                    {w.status === 'past' && (
                      <span className="mm-muted" style={{ fontSize: 11 }}>
                        {t('events.eventEnded')}
                      </span>
                    )}
                    {w.status === 'upcoming' && w.countdownSeconds !== null && (
                      <span style={{ fontSize: 11, color: '#9b5802', fontWeight: 900 }}>
                        {t('events.startsIn', { time: formatCountdownDuration(w.countdownSeconds) })}
                      </span>
                    )}
                  </div>
                </div>
                {w.status === 'live' ? (
                  <span style={{ color: '#9b5802', fontWeight: 900, fontSize: 14 }} aria-hidden="true">
                    ⓘ
                  </span>
                ) : (
                  <ChevronIcon direction={rtl ? 'left' : 'right'} />
                )}
              </button>

              {w.status === 'live' && (
                <GameButton
                  variant="gold"
                  size="sm"
                  fullWidth
                  data-testid="go-to-home-event"
                  onClick={() => handleGoToHomeEvent(w)}
                >
                  {t('events.goToEvent')} →
                </GameButton>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Compact Popup: Milestone Reward Details */}
      <GameModal
        open={Boolean(selectedMilestone)}
        title={t('events.rewardDetailsTitle')}
        closeLabel={t('common.close')}
        onClose={() => setSelectedMilestone(null)}
      >
        {selectedMilestone && (
          <div className="mm-stack" style={{ justifyItems: 'center', textAlign: 'center' }}>
            <div className="mm-reward-detail-icon">
              <GamePicture
                src={selectedMilestone.iconUrl}
                alt={selectedMilestone.title}
                width={82}
                height={82}
                fit="contain"
              />
            </div>
            <strong style={{ fontSize: 17, color: 'var(--mm-cream-ink)' }}>
              {selectedMilestone.title}
            </strong>
            <span className="mm-badge mm-badge--gold">
              {formatLocalizedNumber(selectedMilestone.targetCount, locale)} {ev?.objectiveLabel}
            </span>
            <p style={{ lineHeight: 1.5, fontSize: 13.5, color: 'var(--mm-cream-ink)', fontWeight: 700 }}>
              {describeMilestoneState(selectedMilestone)}
            </p>
            {selectedMilestone.status === 'claimable' ? (
              <GameButton
                variant="gold"
                fullWidth
                soundKey={selectedMilestone.rewardType === 'myth_box' ? 'tab_switch' : 'reward_claim'}
                disabled={claimMutation.isPending}
                onClick={() => void handleClaimMilestone(selectedMilestone)}
              >
                {t('events.claim')}
              </GameButton>
            ) : (
              <GameButton variant="blue" fullWidth onClick={() => setSelectedMilestone(null)}>
                {t('common.continue')}
              </GameButton>
            )}
          </div>
        )}
      </GameModal>

      {/* Compact Popup: Contribution Eligibility */}
      <GameModal
        open={eligibilityOpen}
        title={t('events.eligibilityModalTitle')}
        closeLabel={t('common.close')}
        onClose={() => setEligibilityOpen(false)}
      >
        <p style={{ lineHeight: 1.5, fontSize: 14, color: 'var(--mm-cream-ink)', fontWeight: 700 }}>
          {t('events.eligibilityModalBody', { min: minimumRequired })}
        </p>
        <div className="mm-timer-box">
          <small>{t('events.yourContribution')}</small>
          <strong>{t('events.duelsUnit', { count: contributionCount })}</strong>
        </div>
        <GameButton variant="gold" onClick={() => setEligibilityOpen(false)}>
          {t('common.continue')}
        </GameButton>
      </GameModal>

      {/* Compact Popup: Bonus Milestone */}
      <GameModal
        open={bonusOpen}
        title={bonusMilestones[0]?.title ?? 'Bonus Milestone'}
        closeLabel={t('common.close')}
        onClose={() => setBonusOpen(false)}
      >
        {bonusMilestones.map((bm) => (
          <div key={bm.id} className="mm-row mm-between">
            <div className="mm-row">
              <div className="mm-reward-icon">
                <GamePicture src={bm.iconUrl} alt={bm.title} width={56} height={56} fit="contain" />
              </div>
              <div className="mm-stack" style={{ gap: 2 }}>
                <strong style={{ color: 'var(--mm-cream-ink)' }}>{bm.title}</strong>
                <span className="mm-muted">
                  {formatLocalizedNumber(bm.targetCount, locale)} {ev?.objectiveLabel}
                </span>
              </div>
            </div>
            {bm.status === 'claimable' ? (
              <GameButton
                variant="gold"
                size="sm"
                data-testid={`claim-milestone-${bm.id}`}
                onClick={() => void handleClaimMilestone(bm)}
              >
                {t('events.claim')}
              </GameButton>
            ) : bm.status === 'claimed' ? (
              <span className="mm-claimed-tag">✓ {t('events.claimed')}</span>
            ) : (
              <LockIcon />
            )}
          </div>
        ))}
      </GameModal>

      {/* Compact Popup: Home Navigation Info */}
      <GameModal
        open={Boolean(homeFallbackWeek)}
        title={t('events.homeFallbackTitle')}
        closeLabel={t('common.close')}
        onClose={() => setHomeFallbackWeek(null)}
      >
        <p style={{ lineHeight: 1.5, fontSize: 14, color: 'var(--mm-cream-ink)', fontWeight: 700 }}>
          {t('events.homeFallbackBody')}
        </p>
        <GameButton variant="gold" onClick={() => setHomeFallbackWeek(null)}>
          {t('common.continue')}
        </GameButton>
      </GameModal>
    </div>
  );
}
