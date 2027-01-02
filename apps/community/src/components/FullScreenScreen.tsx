import { sfxPlayer } from '@minimyths/ui';
import { useEffect, useRef, type ReactNode } from 'react';

export interface FullScreenScreenProps {
  title: string;
  backLabel: string;
  closeLabel: string;
  theme?: 'archives' | 'agora' | 'arena';
  onBack: () => void;
  onCloseCommunity?: () => void | undefined;
  initialScrollTop?: number | undefined;
  onScrollPositionChange?: ((scrollTop: number) => void) | undefined;
  testId?: string;
  children: ReactNode;
}

export function FullScreenScreen({
  title,
  backLabel,
  closeLabel,
  theme = 'archives',
  onBack,
  onCloseCommunity,
  initialScrollTop = 0,
  onScrollPositionChange,
  testId,
  children,
}: FullScreenScreenProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollerRef.current;
    if (el && initialScrollTop > 0) {
      el.scrollTop = initialScrollTop;
    }
  }, [initialScrollTop]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        sfxPlayer.play('modal_close');
        onBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid={testId}
      className={`mm-screen-overlay mm-screen-overlay--${theme}`}
    >
      <div className="mm-screen-frame">
        <header className="mm-screen-header">
          <button
            type="button"
            className="mm-screen-back-btn"
            data-testid="screen-back-btn"
            aria-label={backLabel}
            onClick={() => {
              sfxPlayer.play('modal_close');
              onBack();
            }}
          >
            <span className="mm-screen-back-chevron" aria-hidden="true">
              ‹
            </span>
            <span>{backLabel}</span>
          </button>

          <h2 className="mm-display mm-screen-title">{title}</h2>

          {onCloseCommunity ? (
            <button
              type="button"
              className="mm-close-btn"
              data-testid="screen-close-btn"
              aria-label={closeLabel}
              onClick={() => {
                sfxPlayer.play('modal_close');
                onCloseCommunity();
              }}
            >
              ✕
            </button>
          ) : (
            <span style={{ width: 34 }} aria-hidden="true" />
          )}
        </header>

        <div
          ref={scrollerRef}
          className="mm-screen-scroll"
          onScroll={(ev) => {
            onScrollPositionChange?.(ev.currentTarget.scrollTop);
          }}
        >
          <div className="mm-screen-body">{children}</div>
        </div>
      </div>
    </div>
  );
}
