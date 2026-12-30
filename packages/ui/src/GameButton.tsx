import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { sfxPlayer } from './sfx.js';

export type GameButtonVariant = 'gold' | 'blue' | 'green' | 'red' | 'purple' | 'inset';

export interface GameButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: GameButtonVariant;
  size?: 'md' | 'sm' | 'icon';
  fullWidth?: boolean;
  soundKey?:
    | 'button_press'
    | 'tab_switch'
    | 'modal_open'
    | 'modal_close'
    | 'vote_select'
    | 'vote_submit'
    | 'reward_claim'
    | 'success_chime'
    | 'error_buzz';
  children: ReactNode;
}

export function GameButton({
  variant = 'blue',
  size = 'md',
  fullWidth = false,
  soundKey = 'button_press',
  className = '',
  onClick,
  children,
  ...rest
}: GameButtonProps) {
  const classes = [
    'mm-btn',
    `mm-btn--${variant}`,
    size === 'sm' ? 'is-sm' : '',
    size === 'icon' ? 'is-icon' : '',
    fullWidth ? 'is-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={rest.type ?? 'button'}
      className={classes}
      onClick={(ev) => {
        if (!rest.disabled) {
          sfxPlayer.play(soundKey);
        }
        onClick?.(ev);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
