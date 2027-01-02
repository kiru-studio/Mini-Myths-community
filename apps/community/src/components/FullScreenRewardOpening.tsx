import type { RevealedRewardItem, RewardBoxTier } from '@minimyths/contracts';
import { formatLocalizedNumber } from '@minimyths/localization';
import { GameButton, GamePicture, RiveCelebration, sfxPlayer } from '@minimyths/ui';
import { useEffect, useMemo, useRef, useState } from 'react';

export interface RewardOpeningPayload {
  rewardType: 'gold' | 'moondust' | 'myth_box' | 'gems' | 'bundle';
  rewardLabel: string;
  rewardAmount: number;
  iconUrl: string;
  receiptId: string;
  boxTier?: RewardBoxTier;
  rewardItems?: RevealedRewardItem[];
}

export interface FullScreenRewardOpeningProps {
  payload: RewardOpeningPayload;
  locale: string;
  reducedMotion?: boolean;
  appPaused?: boolean;
  youGotLabel: string;
  collectLabel: string;
  continueLabel: string;
  tapOpenLabel: string;
  tapAgainLabel: string;
  oneMoreLabel: string;
  boxTierNames: Record<RewardBoxTier, string>;
  onComplete: () => void;
}

interface TierVisualConfig {
  taps: number;
  stars: number;
  rarityLabel: string;
  bgTop: string;
  bgBottom: string;
  glow: string;
  rayColor: string;
  beam: string;
  accent: string;
}

// Faithful palette ported directly from Mini-Verse RewardBoxes.cs
const TIER_VISUALS: Record<RewardBoxTier, TierVisualConfig> = {
  wooden: {
    taps: 2,
    stars: 1,
    rarityLabel: 'COMMON',
    bgTop: '#4c9bff',
    bgBottom: '#1c44b2',
    glow: 'rgba(255, 217, 138, 0.72)',
    rayColor: 'rgba(255, 255, 255, 0.30)',
    beam: '#ffe2a0',
    accent: '#ffd86b',
  },
  stone: {
    taps: 3,
    stars: 2,
    rarityLabel: 'RARE',
    bgTop: '#5e8ad0',
    bgBottom: '#213878',
    glow: 'rgba(214, 236, 255, 0.75)',
    rayColor: 'rgba(143, 219, 255, 0.32)',
    beam: '#bae8ff',
    accent: '#8fdbff',
  },
  royal: {
    taps: 3,
    stars: 3,
    rarityLabel: 'EPIC',
    bgTop: '#a765ff',
    bgBottom: '#3e168f',
    glow: 'rgba(255, 212, 90, 0.78)',
    rayColor: 'rgba(255, 216, 74, 0.34)',
    beam: '#ffe885',
    accent: '#ffd84a',
  },
  crystal: {
    taps: 3,
    stars: 4,
    rarityLabel: 'LEGENDARY',
    bgTop: '#45d4f6',
    bgBottom: '#2b42b8',
    glow: 'rgba(200, 255, 255, 0.85)',
    rayColor: 'rgba(169, 255, 244, 0.36)',
    beam: '#d9ffff',
    accent: '#a9fff4',
  },
  olympus: {
    taps: 3,
    stars: 5,
    rarityLabel: 'MYTHIC',
    bgTop: '#ffc85a',
    bgBottom: '#c95a16',
    glow: 'rgba(255, 246, 208, 0.90)',
    rayColor: 'rgba(255, 242, 178, 0.42)',
    beam: '#fff3ba',
    accent: '#fff6d0',
  },
  gift: {
    taps: 2,
    stars: 0,
    rarityLabel: 'GIFT',
    bgTop: '#3fd9c8',
    bgBottom: '#146a88',
    glow: 'rgba(255, 229, 138, 0.82)',
    rayColor: 'rgba(255, 240, 178, 0.34)',
    beam: '#fff2b0',
    accent: '#ffe58a',
  },
};

function defaultItemsForPayload(payload: RewardOpeningPayload): RevealedRewardItem[] {
  if (payload.rewardItems && payload.rewardItems.length > 0) {
    return payload.rewardItems;
  }
  if (payload.rewardType === 'moondust') {
    return [
      {
        kind: 'moondust',
        label: payload.rewardLabel,
        amount: payload.rewardAmount,
        iconUrl: '/assets/reward_moondust.png',
        accentColor: '#7ebeff',
      },
    ];
  }
  if (payload.rewardType === 'gems') {
    return [
      {
        kind: 'sundust',
        label: payload.rewardLabel,
        amount: payload.rewardAmount,
        iconUrl: '/assets/reward_sundust.png',
        accentColor: '#ffd447',
      },
    ];
  }
  if (payload.rewardType === 'bundle') {
    return [
      {
        kind: 'bundle',
        label: payload.rewardLabel,
        amount: payload.rewardAmount,
        iconUrl: '/assets/reward_bundle.png',
        accentColor: '#ffd447',
      },
    ];
  }
  if (payload.rewardType === 'myth_box') {
    return [
      {
        kind: 'moondust',
        label: '150 Moondust',
        amount: 150,
        iconUrl: '/assets/reward_moondust.png',
        accentColor: '#8ec7ff',
      },
      {
        kind: 'stardust',
        label: '15 Stardust',
        amount: 15,
        iconUrl: '/assets/reward_stardust.png',
        accentColor: '#ec8eff',
      },
      {
        kind: 'sundust',
        label: '5 Sundust',
        amount: 5,
        iconUrl: '/assets/reward_sundust.png',
        accentColor: '#ffd447',
      },
    ];
  }
  return [
    {
      kind: 'gold',
      label: payload.rewardLabel,
      amount: payload.rewardAmount,
      iconUrl: payload.iconUrl || '/assets/reward_gold.png',
      accentColor: '#ffd447',
    },
  ];
}

export function FullScreenRewardOpening({
  payload,
  locale,
  reducedMotion = false,
  appPaused = false,
  youGotLabel,
  collectLabel,
  continueLabel,
  tapOpenLabel,
  tapAgainLabel,
  oneMoreLabel,
  boxTierNames,
  onComplete,
}: FullScreenRewardOpeningProps) {
  const isBox = payload.rewardType === 'myth_box';
  const tier: RewardBoxTier = payload.boxTier ?? 'olympus';
  const vis = TIER_VISUALS[tier];
  const revealedItems = useMemo(() => defaultItemsForPayload(payload), [payload]);

  const [tapsDone, setTapsDone] = useState(0);
  const [phase, setPhase] = useState<'box_idle' | 'bursting' | 'revealed'>(
    isBox ? 'box_idle' : 'revealed'
  );
  const [pulseKey, setPulseKey] = useState(0);
  const lockRef = useRef(false);

  useEffect(() => {
    setTapsDone(0);
    setPhase(isBox ? 'box_idle' : 'revealed');
    setPulseKey(0);
    lockRef.current = false;
  }, [isBox, payload.receiptId]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && phase === 'revealed') {
        ev.preventDefault();
        sfxPlayer.play('modal_close');
        onComplete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onComplete, phase]);

  const handleTapBox = () => {
    if (phase !== 'box_idle' || lockRef.current) return;
    const nextTap = tapsDone + 1;
    setPulseKey((k) => k + 1);

    if (nextTap < vis.taps) {
      sfxPlayer.play('chest_tap');
      setTapsDone(nextTap);
      return;
    }

    lockRef.current = true;
    setTapsDone(vis.taps);
    setPhase('bursting');
    sfxPlayer.play('chest_burst');

    const delayMs = reducedMotion ? 100 : 420;
    window.setTimeout(() => {
      sfxPlayer.play('chest_open');
    }, Math.round(delayMs * 0.35));

    window.setTimeout(() => {
      setPhase('revealed');
      sfxPlayer.play('reward_claim');
      sfxPlayer.play('success_chime');
      lockRef.current = false;
    }, delayMs);
  };

  const boxAssetSrc = (() => {
    if (phase === 'bursting') return `/assets/box_${tier}_open.png`;
    if (tapsDone === 0) return `/assets/box_${tier}.png`;
    if (tapsDone === 1) return `/assets/box_${tier}_tap1.png`;
    return `/assets/box_${tier}_tap2.png`;
  })();

  const tapPrompt = (() => {
    if (tapsDone === 0) return tapOpenLabel;
    if (tapsDone === vis.taps - 1) return oneMoreLabel;
    return tapAgainLabel;
  })();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isBox ? boxTierNames[tier] : payload.rewardLabel}
      data-testid="reward-opening-overlay"
      className={`mm-reward-stage mm-reward-stage--${tier} ${
        phase === 'bursting' ? 'is-bursting' : phase === 'revealed' ? 'is-revealed' : 'is-box'
      }`}
      style={{
        background: `radial-gradient(circle at 50% 44%, ${vis.bgTop} 0%, ${vis.bgBottom} 76%, #09132e 100%)`,
      }}
    >
      {/* Atmospheric Light Rays + Radiant Well (NO card backs / NO rectangular borders!) */}
      {!reducedMotion && !appPaused && (
        <div
          aria-hidden="true"
          className="mm-stage-rays"
          style={{
            background: `repeating-conic-gradient(from 0deg, ${vis.rayColor} 0deg 14deg, transparent 14deg 30deg)`,
          }}
        />
      )}

      <div
        aria-hidden="true"
        className="mm-stage-halo"
        style={{ background: `radial-gradient(circle, ${vis.glow} 0%, transparent 68%)` }}
      />

      {phase === 'bursting' && (
        <div
          aria-hidden="true"
          className="mm-stage-beam"
          style={{ background: `linear-gradient(180deg, transparent 0%, ${vis.beam} 50%, #ffffff 100%)` }}
        />
      )}

      <div className="mm-stage-inner">
        {isBox && phase !== 'revealed' ? (
          <div className="mm-stage-box-wrap">
            <div className="mm-stage-tier-header">
              <span className="mm-stage-rarity-pill" style={{ color: vis.accent }}>
                {vis.rarityLabel}
                {vis.stars > 0 ? ` · ${'★'.repeat(vis.stars)}` : ''}
              </span>
              <h2 className="mm-display mm-stage-title">{boxTierNames[tier]}</h2>
            </div>

            <button
              key={pulseKey}
              type="button"
              data-testid="myth-box-tap-target"
              className={`mm-stage-box-btn is-tap-${tapsDone} ${phase === 'bursting' ? 'is-opening' : ''}`}
              aria-label={tapPrompt}
              onClick={handleTapBox}
            >
              <GamePicture
                src={boxAssetSrc}
                alt={boxTierNames[tier]}
                width={230}
                height={230}
                fit="contain"
                eager
              />
            </button>

            <div className="mm-stage-taps-bar" aria-label="Opening taps remaining">
              {Array.from({ length: vis.taps }).map((_, idx) => (
                <span
                  key={idx}
                  className={`mm-stage-tap-pip ${idx < tapsDone ? 'is-done' : ''}`}
                />
              ))}
            </div>

            <p className="mm-display mm-stage-tap-prompt">{tapPrompt}</p>
          </div>
        ) : (
          <div className="mm-stage-reveal-wrap">
            <RiveCelebration
              active
              appPaused={appPaused}
              reducedMotion={reducedMotion}
            />

            {isBox && (
              <span className="mm-stage-rarity-pill" style={{ color: vis.accent }}>
                {boxTierNames[tier]}
              </span>
            )}

            <h2 className="mm-display mm-stage-title" data-testid="reward-revealed-heading">
              {youGotLabel}
            </h2>

            {/* Pure transparent 3D objects floating over celebration glow — ZERO card backs or boxes */}
            <div
              className={`mm-stage-objects-row ${
                revealedItems.length > 1 ? 'is-multi' : 'is-single'
              }`}
              data-testid="reward-objects-reveal"
            >
              {revealedItems.map((item, idx) => (
                <div
                  key={`${item.kind}-${idx}`}
                  className="mm-stage-object"
                  style={{ animationDelay: `${idx * 90}ms` }}
                >
                  <div
                    className="mm-stage-object-glow"
                    style={{
                      background: `radial-gradient(circle, ${item.accentColor ?? vis.accent}66 0%, transparent 68%)`,
                    }}
                    aria-hidden="true"
                  />
                  <div
                    className={`mm-stage-object-figure ${
                      item.characterId ? 'is-portrait' : ''
                    }`}
                  >
                    <GamePicture
                      src={item.iconUrl}
                      alt={item.label}
                      width={revealedItems.length > 1 ? 82 : 152}
                      height={revealedItems.length > 1 ? 82 : 152}
                      fit="contain"
                      eager
                    />
                  </div>
                  <strong className="mm-display mm-stage-object-amount">
                    +{formatLocalizedNumber(item.amount, locale)}
                  </strong>
                  <span className="mm-stage-object-label">{item.label}</span>
                </div>
              ))}
            </div>

            <div className="mm-stage-foot">
              <span className="mm-stage-receipt">Receipt #{payload.receiptId}</span>
              <GameButton
                variant="gold"
                size="md"
                data-testid="collect-reward-btn"
                onClick={onComplete}
              >
                {collectLabel || continueLabel}
              </GameButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
