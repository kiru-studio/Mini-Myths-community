import { useEffect, useState } from 'react';
import { GameButton } from './GameButton.js';
import { GamePicture } from './GamePanel.js';
import { RiveCelebration } from './RiveCelebration.js';
import { sfxPlayer } from './sfx.js';

export interface RewardShowcaseProps {
  rewardType: 'gold' | 'moondust' | 'myth_box' | 'gems' | 'bundle';
  rewardLabel: string;
  iconUrl: string;
  receiptId?: string;
  reducedMotion: boolean;
  appPaused: boolean;
  continueLabel: string;
  tapOpenLabel: string;
  tapAgainLabel: string;
  oneMoreLabel: string;
  onContinue: () => void;
}

const BOX_HINT_KEYS = ['tap1', 'tap2', 'tap3'] as const;
const BOX_STAGE_SRCS = [
  '/assets/box_olympus.png',
  '/assets/box_olympus_tap1.png',
  '/assets/box_olympus_tap2.png',
] as const;

export function RewardShowcase({
  rewardType,
  rewardLabel,
  iconUrl,
  reducedMotion,
  appPaused,
  continueLabel,
  tapOpenLabel,
  tapAgainLabel,
  oneMoreLabel,
  onContinue,
}: RewardShowcaseProps) {
  const isBox = rewardType === 'myth_box';
  // Non-box rewards go straight to card-flip reveal; Myth Box uses Mini-Verse 3-tap opening unless reducedMotion
  const [tapStage, setTapStage] = useState<number>(isBox && !reducedMotion ? 0 : 3);
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (isBox) {
      sfxPlayer.preload(['chest_tap', 'chest_open', 'chest_burst']);
    }
    if (!isBox || reducedMotion) {
      setTapStage(3);
      return;
    }
    setTapStage(0);
  }, [isBox, reducedMotion, iconUrl]);

  const handleTapBox = () => {
    if (tapStage >= 3) return;
    const next = tapStage + 1;
    setShaking(true);
    window.setTimeout(() => setShaking(false), 260);
    if (next < 3) {
      sfxPlayer.play('chest_tap');
    } else {
      sfxPlayer.play('chest_open');
      window.setTimeout(() => sfxPlayer.play('chest_burst'), 180);
    }
    setTapStage(next);
  };

  const hintText =
    tapStage === 0 ? tapOpenLabel : tapStage === 1 ? tapAgainLabel : oneMoreLabel;

  const isRevealed = tapStage >= 3;
  const currentBoxSrc = BOX_STAGE_SRCS[Math.min(tapStage, 2)] ?? '/assets/box_olympus.png';
  const resolvedRevealIcon =
    rewardType === 'myth_box'
      ? '/assets/box_olympus_open.png'
      : iconUrl || (rewardType === 'moondust' ? '/assets/reward_moondust.png' : '/assets/reward_gold.png');

  return (
    <div
      className={`mm-reward-stage ${isBox ? 'mm-reward-stage--myth_box' : 'mm-reward-stage--currency'}`}
      data-testid="reward-celebration-stage"
    >
      <div className={`mm-sunburst ${isRevealed ? 'is-active' : ''}`} aria-hidden="true" />
      <RiveCelebration active={isRevealed} reducedMotion={reducedMotion} appPaused={appPaused} />

      {!isRevealed ? (
        <button
          type="button"
          className={`mm-chest-tap-stage tap-${BOX_HINT_KEYS[tapStage] ?? 'tap1'} ${shaking ? 'is-shaking' : ''}`}
          data-testid="myth-box-tap-area"
          onClick={handleTapBox}
        >
          <div className="mm-chest-pips" aria-label={`${tapStage} / 3`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`mm-chest-pip ${i < tapStage ? 'is-lit' : ''}`} />
            ))}
          </div>
          <div className="mm-chest-sprite">
            <GamePicture src={currentBoxSrc} alt="Olympus Myth Box" width={152} height={152} fit="contain" eager />
          </div>
          <span className="mm-display mm-chest-hint">{hintText}</span>
        </button>
      ) : (
        <div className="mm-reward-revealed">
          <div className="mm-reward-card-flip" data-testid="reward-card-revealed">
            <div className="mm-reward-card-inner">
              <div className="mm-reward-card-face mm-reward-card-face--back">
                <GamePicture src="/assets/card_back.png" alt="" width={110} height={138} fit="contain" />
              </div>
              <div className="mm-reward-card-face mm-reward-card-face--front">
                <GamePicture src={resolvedRevealIcon} alt={rewardLabel} width={104} height={104} fit="contain" eager />
              </div>
            </div>
          </div>

          <div className="mm-victory-ribbon">
            <GamePicture src="/assets/banner_victory.png" alt="" width={310} height={88} fit="contain" eager />
            <span className="mm-display mm-victory-label">{rewardLabel}</span>
          </div>

          <GameButton variant="gold" fullWidth onClick={onContinue}>
            {continueLabel}
          </GameButton>
        </div>
      )}
    </div>
  );
}
