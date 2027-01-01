import { useEffect, useRef, type ReactNode } from 'react';
import { GameButton } from './GameButton.js';
import { sfxPlayer } from './sfx.js';

export interface GameModalProps {
  open: boolean;
  title: string;
  closeLabel?: string;
  onClose: () => void;
  children: ReactNode;
}

export function GameModal({
  open,
  title,
  closeLabel = 'Close',
  onClose,
  children,
}: GameModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!open) return;
    sfxPlayer.play('modal_open');
    const prevFocus = document.activeElement as HTMLElement | null;
    modalRef.current?.focus({ preventScroll: true });

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        sfxPlayer.play('modal_close');
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="mm-modal-backdrop"
      role="presentation"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) {
          sfxPlayer.play('modal_close');
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="mm-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="mm-modal-head">
          <h2 className="mm-display mm-modal-title">{title}</h2>
          <GameButton
            variant="red"
            size="icon"
            soundKey="modal_close"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M3 3l10 10M13 3L3 13"
                stroke="#fff"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </GameButton>
        </div>
        <div className="mm-stack">{children}</div>
      </div>
    </div>
  );
}
