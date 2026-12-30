import type { CommunityMilestone, WeeklyEvent } from '@minimyths/contracts';
import {
  formatCountdownDuration,
  formatLocalizedDateRange,
  formatLocalizedNumber,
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
  RiveCelebration,
  sfxPlayer,
} from '@minimyths/ui';
import { unityBridge } from '@minimyths/unity-bridge';
import { useEffect, useState } from 'react';
import { communityHooks, useToast } from '../context/CommunityContext.js';

export interface EventsTabProps {
  locale: string;
  reducedMotion: boolean;
  appPaused: boolean;
}

export function EventsTab({ locale, reducedMotion, appPaused }: EventsTabProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const eventQuery = communityHooks.useSeasonalEventQuery();
  const contribQuery = communityHooks.usePlayerContributionQuery();
  const calendarQuery = communityHooks.useWeeklyCalendarQuery();
  const claimMutation = communityHooks.useClaimMilestoneMutation();
  const analyticsMutation = communityHooks.useAnalyticsEventMutation();

  const [eligibilityOpen, setEligibilityOpen] = useState(false);
  const [bonusOpen, setBonusOpen] = useState(false);
  const [selectedWeek, setSelectedWeek] = useState<WeeklyEvent | null>(null);
  const [homeFallbackWeek, setHomeFallbackWeek] = useState<WeeklyEvent | null>(null);
  const [claimedModal, setClaimedModal] = useState<{
    label: string;
    iconUrl: string;
    receiptId: string;
  } | null>(null);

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
    if (!ev) return;
    try {
      const res = await claimMutation.mutateAsync({
        milestoneId: milestone.id,
        idempotencyKey: `claim:${ev.id}:${milestone.id}`,
      });
      sfxPlayer.play('reward_claim');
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

      if (!sentToUnity.sent) {
        setClaimedModal({
          label: milestone.title,
          iconUrl: milestone.iconUrl,
          receiptId: res.receiptId,
        });
      }
    } catch (err) {
      sfxPlayer.play('error_buzz');
      showToast(err instanceof Error ? err.message : 'Unable to claim milestone', 'error');
    }
  };

  const handleGoToHomeEvent = (week: WeeklyEvent) => {
    analyticsMutation.mutate({
      eventName: 'weekly_home_navigated',
      tab: 'events',
      metadata: { weekId: week.id, weekNumber: week.weekNumber },
    });
    const sent = unityBridge.send('navigateHomeEvent', week.homeDeepLinkPayload);
    if (!sent.sent) {
      setHomeFallbackWeek(week);
    }
  };

  const primaryMilestones = (ev?.milestones ?? []).filter((m) => !m.isBonus);
  const bonusMilestones = (ev?.milestones ?? []).filter((m) => m.isBonus);
  const contributionCount = contribQuery.data?.contributionCount ?? 0;
  const minimumRequired = ev?.minimumContribution ?? 5;
  const isEligible = contributionCount >= minimumRequired;

  return (
    <div className="mm-tab-stage">
      {/* Season-Long Community Event */}
      {eventQuery.isLoading ? (
        <div className="mm-panel mm-panel--hero">
          <div className="mm-skeleton" style={{ height: 320 }} />
        </div>
      ) : ev ? (
        <GamePanel variant="hero">
          <div className="mm-hero-media">
            <GamePicture src={ev.bannerUrl} alt={ev.title} eager />
            <div className="mm-hero-scrim" />
            <span className="mm-badge mm-badge--gold mm-hero-ribbon">
              {ev.seasonName}
            </span>
            <span className="mm-badge mm-badge--dark mm-hero-counter">
              ◷ {formatCountdownDuration(seasonSecondsLeft)}
            </span>
          </div>

          <div className="mm-hero-body" style={{ gap: 14 }}>
            <div style={{ textAlign: 'center', display: 'grid', gap: 4 }}>
              <h2 className="mm-display" style={{ fontSize: 22 }}>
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
              <small className="mm-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {t('events.globalProgress')}
              </small>
              <div className="mm-goal-numbers">
                <strong>{formatLocalizedNumber(ev.globalProgress, locale)}</strong>
                <span> / {formatLocalizedNumber(ev.targetCount, locale)}</span>
              </div>
            </div>

            {/* Milestone Progress Road */}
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
              {primaryMilestones.map((m) => (
                <div
                  key={m.id}
                  data-testid={`milestone-card-${m.id}`}
                  className={`mm-reward-card ${m.status === 'claimable' ? 'is-claimable' : ''}`}
                >
                  <span className="mm-muted" style={{ fontSize: 11 }}>
                    {formatLocalizedNumber(m.targetCount, locale, true)}
                  </span>
                  <div className="mm-reward-icon">
                    <GamePicture src={m.iconUrl} alt={m.title} width={56} height={56} />
                  </div>
                  <strong className="mm-reward-title">{m.title}</strong>

                  <div className="mm-reward-footer">
                    {m.status === 'claimed' ? (
                      <span style={{ color: '#79e88a', fontWeight: 900, fontSize: 12 }}>
                        ✓ {t('events.claimed')}
                      </span>
                    ) : m.status === 'claimable' ? (
                      <GameButton
                        variant="gold"
                        size="sm"
                        fullWidth
                        soundKey="reward_claim"
                        data-testid={`claim-milestone-${m.id}`}
                        disabled={claimMutation.isPending}
                        onClick={() => void handleClaimMilestone(m)}
                      >
                        {t('events.claim')}
                      </GameButton>
                    ) : m.status === 'pending_reconciliation' ? (
                      <span style={{ color: '#ffd447', fontWeight: 800, fontSize: 11 }}>
                        {t('events.pendingReconciliation')}
                      </span>
                    ) : m.status === 'expired' ? (
                      <span className="mm-muted" style={{ fontSize: 11 }}>
                        {t('events.expired')}
                      </span>
                    ) : (
                      <span className="mm-row" style={{ gap: 4, fontSize: 11, color: '#9fc2ec', fontWeight: 800 }}>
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
              ))}
            </div>

            {/* Player Contribution & Eligibility */}
            <button
              type="button"
              className="mm-archive-row"
              data-testid="open-eligibility-modal"
              onClick={() => setEligibilityOpen(true)}
            >
              <div className="mm-stack" style={{ gap: 2 }}>
                <span>{t('events.yourContribution')}</span>
                <span
                  style={{
                    fontSize: 12,
                    color: isEligible ? '#79e88a' : '#ffd447',
                    fontWeight: 800,
                  }}
                >
                  {isEligible
                    ? `✓ ${t('events.eligible')}`
                    : t('events.notEligible', { remaining: Math.max(0, minimumRequired - contributionCount) })}
                </span>
              </div>
              <strong style={{ color: '#ffd447', fontSize: 15 }}>
                {t('events.duelsUnit', { count: formatLocalizedNumber(contributionCount, locale) })} ⓘ
              </strong>
            </button>

            {/* Optional Bonus Milestones (rendered only when configured) */}
            {ev.hasBonusMilestones && bonusMilestones[0] && (
              <button
                type="button"
                className="mm-archive-row"
                data-testid="open-bonus-milestone"
                onClick={() => setBonusOpen(true)}
              >
                <span className="mm-row">
                  <ArchiveIcon />
                  <span>
                    {t('events.bonusBanner', {
                      target: formatLocalizedNumber(bonusMilestones[0].targetCount, locale),
                    })}
                  </span>
                </span>
                <ChevronIcon direction="right" />
              </button>
            )}
          </div>
        </GamePanel>
      ) : null}

      {/* Weekly Event Calendar (Schedule & Home Deep-Link Only) */}
      <div className="mm-section-heading">
        <h2 className="mm-display mm-section-title">{t('events.calendarHeading')}</h2>
        {calendarQuery.data && <span className="mm-muted">{calendarQuery.data.seasonName}</span>}
      </div>

      <div className="mm-timeline">
        {(calendarQuery.data?.weeks ?? []).map((w) => (
          <div
            key={w.id}
            data-testid={`weekly-event-${w.weekNumber}`}
            className={`mm-week-row is-${w.status}`}
          >
            <div className="mm-week-rail">
              <small>{t('events.weekLabel', { num: w.weekNumber })}</small>
              <span className="mm-week-node">{w.weekNumber}</span>
              <span className="mm-week-line" />
            </div>

            <div className="mm-week-card">
              {w.status === 'live' && (
                <div className="mm-row mm-between" style={{ fontSize: 12, fontWeight: 900 }}>
                  <span style={{ color: '#79e88a' }}>● {t('common.liveNow')}</span>
                  {w.countdownSeconds !== null && (
                    <span style={{ color: '#ffd447' }}>
                      {t('events.endsIn', { time: formatCountdownDuration(w.countdownSeconds) })}
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                className="mm-row mm-between"
                style={{ textAlign: 'start', width: '100%' }}
                onClick={() => setSelectedWeek(w)}
              >
                <div className="mm-row mm-grow">
                  <div className="mm-week-icon">
                    <GamePicture src={w.iconUrl} alt={w.title} width={38} height={38} />
                  </div>
                  <div className="mm-stack" style={{ gap: 2 }}>
                    <strong style={{ fontSize: 15, color: '#ffffff' }}>{w.title}</strong>
                    <span className="mm-muted" style={{ fontSize: 12 }}>
                      {formatLocalizedDateRange(w.startsAt, w.endsAt, locale)}
                    </span>
                    {w.status === 'past' && (
                      <span className="mm-muted" style={{ fontSize: 11 }}>
                        {t('events.eventEnded')}
                      </span>
                    )}
                    {w.status === 'upcoming' && w.countdownSeconds !== null && (
                      <span style={{ fontSize: 11, color: '#ffd447', fontWeight: 800 }}>
                        {t('events.startsIn', { time: formatCountdownDuration(w.countdownSeconds) })}
                      </span>
                    )}
                  </div>
                </div>
                <ChevronIcon direction="right" />
              </button>

              {w.status === 'live' && (
                <GameButton
                  variant="gold"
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

      {/* Modal: Contribution Eligibility */}
      <GameModal
        open={eligibilityOpen}
        title={t('events.eligibilityModalTitle')}
        closeLabel={t('common.close')}
        onClose={() => setEligibilityOpen(false)}
      >
        <p style={{ lineHeight: 1.5, fontSize: 14 }}>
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

      {/* Modal: Bonus Milestone */}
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
                <GamePicture src={bm.iconUrl} alt={bm.title} width={56} height={56} />
              </div>
              <div className="mm-stack" style={{ gap: 2 }}>
                <strong>{bm.title}</strong>
                <span className="mm-muted">
                  {formatLocalizedNumber(bm.targetCount, locale)} {ev?.objectiveLabel}
                </span>
              </div>
            </div>
            {bm.status === 'claimable' ? (
              <GameButton variant="gold" size="sm" onClick={() => void handleClaimMilestone(bm)}>
                {t('events.claim')}
              </GameButton>
            ) : bm.status === 'claimed' ? (
              <span style={{ color: '#79e88a', fontWeight: 900 }}>✓ {t('events.claimed')}</span>
            ) : (
              <LockIcon />
            )}
          </div>
        ))}
      </GameModal>

      {/* Modal: Weekly Event Info */}
      <GameModal
        open={Boolean(selectedWeek)}
        title={selectedWeek?.title ?? ''}
        closeLabel={t('common.close')}
        onClose={() => setSelectedWeek(null)}
      >
        {selectedWeek && (
          <>
            <span className="mm-muted">
              {formatLocalizedDateRange(selectedWeek.startsAt, selectedWeek.endsAt, locale)}
            </span>
            <p style={{ lineHeight: 1.5, fontSize: 14 }}>{selectedWeek.description}</p>
            {selectedWeek.status === 'live' && (
              <GameButton
                variant="gold"
                fullWidth
                onClick={() => {
                  const target = selectedWeek;
                  setSelectedWeek(null);
                  handleGoToHomeEvent(target);
                }}
              >
                {t('events.goToEvent')} →
              </GameButton>
            )}
          </>
        )}
      </GameModal>

      {/* Modal: Reward Claimed Celebration (browser fallback when native Unity overlay absent) */}
      <GameModal
        open={Boolean(claimedModal)}
        title={t('events.rewardClaimedTitle')}
        closeLabel={t('common.close')}
        onClose={() => setClaimedModal(null)}
      >
        {claimedModal && (
          <div className="mm-stack" style={{ justifyItems: 'center', textAlign: 'center' }}>
            <RiveCelebration active reducedMotion={reducedMotion} appPaused={appPaused} />
            <div style={{ width: 92, height: 92 }}>
              <GamePicture src={claimedModal.iconUrl} alt={claimedModal.label} width={92} height={92} />
            </div>
            <h3 className="mm-display" style={{ fontSize: 22, color: '#ffd447' }}>
              {claimedModal.label}
            </h3>
            <GameButton variant="gold" fullWidth onClick={() => setClaimedModal(null)}>
              {t('common.continue')}
            </GameButton>
          </div>
        )}
      </GameModal>

      {/* Modal: Native Home Navigation Fallback */}
      <GameModal
        open={Boolean(homeFallbackWeek)}
        title={t('events.homeFallbackTitle')}
        closeLabel={t('common.close')}
        onClose={() => setHomeFallbackWeek(null)}
      >
        <p style={{ lineHeight: 1.5, fontSize: 14 }}>{t('events.homeFallbackBody')}</p>
        <GameButton variant="gold" onClick={() => setHomeFallbackWeek(null)}>
          {t('common.continue')}
        </GameButton>
      </GameModal>
    </div>
  );
}
