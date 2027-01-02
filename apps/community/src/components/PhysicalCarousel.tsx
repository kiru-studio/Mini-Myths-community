import { ChevronIcon, sfxPlayer } from '@minimyths/ui';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export interface PhysicalCarouselProps<T> {
  items: readonly T[];
  activeIndex: number;
  onIndexChange: (nextIndex: number) => void;
  getKey: (item: T) => string;
  getLabel: (item: T) => string;
  rtl?: boolean;
  reducedMotion?: boolean;
  prevLabel?: string;
  nextLabel?: string;
  ariaLabel?: string;
  viewportClassName?: string;
  showArrows?: boolean;
  showDots?: boolean;
  peekPx?: number;
  renderSlide: (item: T, index: number, isActive: boolean) => ReactNode;
  renderFooter?: (activeItem: T, index: number, dots: ReactNode) => ReactNode;
}

export function PhysicalCarousel<T>({
  items,
  activeIndex,
  onIndexChange,
  getKey,
  getLabel,
  rtl = false,
  reducedMotion = false,
  prevLabel = 'Previous',
  nextLabel = 'Next',
  ariaLabel = 'Carousel',
  viewportClassName = '',
  showArrows = true,
  showDots = true,
  peekPx = 14,
  renderSlide,
  renderFooter,
}: PhysicalCarouselProps<T>) {
  const count = items.length;
  const clampedIndex = count > 0 ? Math.max(0, Math.min(count - 1, activeIndex)) : 0;

  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(340);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    width: number;
    lock: null | 'x' | 'y';
  } | null>(null);

  const suppressClickRef = useRef(false);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setViewportWidth(w);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setDragOffsetPx(0);
    setIsDragging(false);
  }, [count, clampedIndex]);

  if (count === 0) return null;

  const effectivePeek = count > 1 ? peekPx : 0;
  const gapPx = count > 1 ? 10 : 0;
  const slideWidth = Math.max(180, viewportWidth - effectivePeek);
  const stepWidth = slideWidth + gapPx;
  const dirSign = rtl ? 1 : -1;

  const baseTranslate = dirSign * clampedIndex * stepWidth;
  // Slightly center active middle slides when neighbor peek is visible; clamp neatly at ends
  const rawTranslate = baseTranslate + dragOffsetPx;
  const finalTranslate = isDragging ? rawTranslate : baseTranslate;

  const moveTo = (targetIdx: number, wrap = false) => {
    if (count <= 1) return;
    let resolved = targetIdx;
    if (wrap) {
      resolved = ((targetIdx % count) + count) % count;
    } else {
      resolved = Math.max(0, Math.min(count - 1, targetIdx));
    }
    if (resolved !== clampedIndex) {
      onIndexChange(resolved);
    }
  };

  const applyElastic = (delta: number): number => {
    // At index 0 trying to pull past start, or at last trying to pull past end
    const goingPrev = dirSign * delta < 0;
    const goingNext = dirSign * delta > 0;
    if ((clampedIndex === 0 && goingPrev) || (clampedIndex === count - 1 && goingNext)) {
      return delta * 0.3;
    }
    return delta;
  };

  const onPointerDown = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    // Let arrow buttons handle clicks cleanly
    if ((ev.target as HTMLElement).closest('button.mm-hero-arrow')) return;

    const w = viewportRef.current?.clientWidth || viewportWidth;
    setViewportWidth(w);
    gestureRef.current = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      lastX: ev.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      width: w,
      lock: null,
    };
    suppressClickRef.current = false;
  };

  const onPointerMove = (ev: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== ev.pointerId) return;
    const dx = ev.clientX - g.startX;
    const dy = ev.clientY - g.startY;

    if (g.lock === null) {
      if (Math.abs(dy) > 7 && Math.abs(dy) > Math.abs(dx) * 1.1) {
        g.lock = 'y';
        gestureRef.current = null;
        return;
      }
      if (Math.abs(dx) > 7 && Math.abs(dx) >= Math.abs(dy) * 0.95) {
        g.lock = 'x';
        suppressClickRef.current = true;
        setIsDragging(true);
        try {
          ev.currentTarget.setPointerCapture(ev.pointerId);
        } catch {
          // Ignore if synthetic CDP/touch pointer cannot be captured
        }
      } else {
        return;
      }
    }

    if (g.lock === 'x') {
      const now = performance.now();
      const dt = Math.max(8, now - g.lastTime);
      const instVel = (ev.clientX - g.lastX) / dt;
      g.velocityX = g.velocityX * 0.35 + instVel * 0.65;
      g.lastX = ev.clientX;
      g.lastTime = now;
      setDragOffsetPx(applyElastic(dx));
    }
  };

  const finishGesture = (ev: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g || g.pointerId !== ev.pointerId) return;
    gestureRef.current = null;

    const dx = ev.clientX - g.startX;
    const dy = ev.clientY - g.startY;
    const idleMs = performance.now() - g.lastTime;
    const lockWasX = g.lock === 'x' || (g.lock === null && Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2);

    setIsDragging(false);
    setDragOffsetPx(0);

    if (lockWasX) {
      const forwardSign = rtl ? 1 : -1;
      const effectiveDelta = dx * forwardSign;
      const effectiveVel = idleMs > 90 ? 0 : g.velocityX * forwardSign;
      const distanceTrigger = Math.min(82, g.width * 0.22);
      const velocityTrigger = Math.abs(effectiveDelta) > 38 && Math.abs(effectiveVel) > 0.4;

      if (effectiveDelta > distanceTrigger || (effectiveDelta > 0 && velocityTrigger)) {
        if (clampedIndex < count - 1) {
          sfxPlayer.play('vote_select');
          moveTo(clampedIndex + 1, false);
        } else if (dx * forwardSign > g.width * 0.35) {
          sfxPlayer.play('vote_select');
          moveTo(0, false);
        }
      } else if (effectiveDelta < -distanceTrigger || (effectiveDelta < 0 && velocityTrigger)) {
        if (clampedIndex > 0) {
          sfxPlayer.play('vote_select');
          moveTo(clampedIndex - 1, false);
        }
      }
      if (Math.abs(dx) > 10) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);
      }
    }
  };

  const activeItem = items[clampedIndex]!;
  const dotsNode =
    count > 1 && showDots ? (
      <div className="mm-dots" role="tablist" aria-label={ariaLabel}>
        {items.map((item, idx) => (
          <button
            key={getKey(item)}
            type="button"
            role="tab"
            aria-label={getLabel(item)}
            aria-selected={idx === clampedIndex}
            className={`mm-dot-btn ${idx === clampedIndex ? 'is-active' : ''}`}
            onClick={() => {
              sfxPlayer.play('button_press');
              moveTo(idx, false);
            }}
          />
        ))}
      </div>
    ) : null;

  return (
    <div className="mm-carousel-root">
      <div
        ref={viewportRef}
        className={`mm-carousel-viewport ${viewportClassName} ${count > 1 ? 'is-multi' : 'is-single'} ${isDragging ? 'is-dragging' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishGesture}
        onPointerCancel={finishGesture}
        onClickCapture={(ev) => {
          if (suppressClickRef.current) {
            ev.stopPropagation();
            ev.preventDefault();
          }
        }}
      >
        <div
          className="mm-carousel-track"
          style={{
            gap: `${gapPx}px`,
            transform: `translate3d(${finalTranslate}px, 0, 0)`,
            transition:
              isDragging || reducedMotion
                ? 'none'
                : 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {items.map((item, idx) => (
            <div
              key={getKey(item)}
              className={`mm-carousel-slide ${idx === clampedIndex ? 'is-active' : ''}`}
              style={{ width: count > 1 ? `${slideWidth}px` : '100%' }}
              aria-hidden={idx !== clampedIndex}
            >
              {renderSlide(item, idx, idx === clampedIndex)}
            </div>
          ))}
        </div>

        {count > 1 && showArrows && (
          <>
            <button
              type="button"
              className="mm-hero-arrow mm-hero-arrow--prev"
              aria-label={prevLabel}
              onClick={(ev) => {
                ev.stopPropagation();
                sfxPlayer.play('vote_select');
                moveTo(clampedIndex - 1, true);
              }}
            >
              <ChevronIcon direction={rtl ? 'right' : 'left'} />
            </button>
            <button
              type="button"
              className="mm-hero-arrow mm-hero-arrow--next"
              aria-label={nextLabel}
              onClick={(ev) => {
                ev.stopPropagation();
                sfxPlayer.play('vote_select');
                moveTo(clampedIndex + 1, true);
              }}
            >
              <ChevronIcon direction={rtl ? 'left' : 'right'} />
            </button>
          </>
        )}
      </div>

      {renderFooter ? renderFooter(activeItem, clampedIndex, dotsNode) : dotsNode}
    </div>
  );
}
