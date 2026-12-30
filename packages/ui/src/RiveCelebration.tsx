import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';

const LazyRiveCanvas = lazy(async () => {
  const mod = await import('@rive-app/react-canvas');
  return {
    default: ({ src, paused }: { src: string; paused: boolean }) => {
      const { RiveComponent, rive } = mod.useRive({
        src,
        autoplay: !paused,
      });

      useEffect(() => {
        if (!rive) return;
        if (paused) rive.pause();
        else rive.play();
      }, [rive, paused]);

      return <RiveComponent style={{ width: '100%', height: '100%' }} />;
    },
  };
});

class ErrorCatcher extends Component<
  { onError: () => void; children: ReactNode },
  { hasError: boolean }
> {
  override state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  override componentDidCatch() {
    this.props.onError();
  }
  override render(): ReactNode {
    return this.state.hasError ? <RewardSparkleFallback /> : this.props.children;
  }
}

export interface RiveCelebrationProps {
  rivSrc?: string;
  active: boolean;
  appPaused?: boolean;
  reducedMotion?: boolean;
}

export function RiveCelebration({
  rivSrc,
  active,
  appPaused = false,
  reducedMotion = false,
}: RiveCelebrationProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [riveFailed, setRiveFailed] = useState(false);

  useEffect(() => {
    if (!containerRef.current || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        setInView(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.1 }
    );
    obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  if (!active || reducedMotion) return null;

  const paused = appPaused || !inView || (typeof document !== 'undefined' && document.hidden);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: 'relative',
        width: '100%',
        height: '120px',
        pointerEvents: 'none',
        display: 'grid',
        placeItems: 'center',
      }}
    >
      {rivSrc && !riveFailed ? (
        <Suspense fallback={<RewardSparkleFallback />}>
          <ErrorCatcher onError={() => setRiveFailed(true)}>
            <LazyRiveCanvas src={rivSrc} paused={paused} />
          </ErrorCatcher>
        </Suspense>
      ) : (
        <RewardSparkleFallback />
      )}
    </div>
  );
}

function RewardSparkleFallback() {
  return (
    <svg width="160" height="100" viewBox="0 0 160 100" fill="none">
      <circle cx="80" cy="50" r="42" fill="url(#burstGrad)" opacity="0.55" />
      <path d="M80 6L84 22L100 26L84 30L80 46L76 30L60 26L76 22Z" fill="#FFE76F" />
      <path d="M28 32L31 41L40 44L31 47L28 56L25 47L16 44L25 41Z" fill="#79E88A" />
      <path d="M132 34L135 43L144 46L135 49L132 58L129 49L120 46L129 43Z" fill="#6ED7FF" />
      <defs>
        <radialGradient id="burstGrad">
          <stop stopColor="#FFE15B" />
          <stop offset="1" stopColor="#FFE15B" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}
