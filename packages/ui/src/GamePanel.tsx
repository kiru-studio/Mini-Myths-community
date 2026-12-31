import type { ReactNode } from 'react';

export interface GamePanelProps {
  variant?: 'default' | 'cream' | 'hero' | 'featured' | 'purple' | 'royal';
  className?: string;
  children: ReactNode;
}

export function GamePanel({ variant = 'cream', className = '', children }: GamePanelProps) {
  const normalized = variant === 'default' ? 'cream' : variant;
  const classes = ['mm-panel', `mm-panel--${normalized}`, className].filter(Boolean).join(' ');
  return <section className={classes}>{children}</section>;
}

export interface GamePictureProps {
  src: string;
  webpSrc?: string | undefined;
  avifSrc?: string | undefined;
  alt: string;
  width?: number | undefined;
  height?: number | undefined;
  fit?: 'cover' | 'contain' | undefined;
  className?: string | undefined;
  eager?: boolean | undefined;
}

const ASSET_REV = 'v=20261231b';

function withAssetRevision(url: string): string {
  if (url.startsWith('/assets/') && !url.includes('?')) {
    return `${url}?${ASSET_REV}`;
  }
  return url;
}

export function GamePicture({
  src,
  webpSrc,
  avifSrc,
  alt,
  width,
  height,
  fit,
  className = '',
  eager = false,
}: GamePictureProps) {
  const resolvedFit = fit ?? (width && height && width === height ? 'contain' : 'cover');
  const stem = src.replace(/\.(png|webp|avif)$/i, '');
  const resolvedAvif = avifSrc ?? `${stem}.avif`;
  const resolvedWebp = webpSrc ?? `${stem}.webp`;
  const resolvedPng = src.endsWith('.png') ? src : `${stem}.png`;

  const assetMap =
    typeof window !== 'undefined'
      ? (window as unknown as { __MM_ASSET_MAP__?: Record<string, string> }).__MM_ASSET_MAP__
      : undefined;
  const inlinedSrc = assetMap?.[resolvedWebp] ?? assetMap?.[resolvedPng] ?? assetMap?.[src];

  if (inlinedSrc) {
    return (
      <picture className={className} style={{ display: 'block', width: '100%', height: '100%' }}>
        <img
          src={inlinedSrc}
          alt={alt}
          width={width}
          height={height}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          style={{ width: '100%', height: '100%', objectFit: resolvedFit, display: 'block' }}
        />
      </picture>
    );
  }

  return (
    <picture className={className} style={{ display: 'block', width: '100%', height: '100%' }}>
      <source srcSet={withAssetRevision(resolvedAvif)} type="image/avif" />
      <source srcSet={withAssetRevision(resolvedWebp)} type="image/webp" />
      <img
        src={withAssetRevision(resolvedPng)}
        alt={alt}
        width={width}
        height={height}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        style={{ width: '100%', height: '100%', objectFit: resolvedFit, display: 'block' }}
      />
    </picture>
  );
}
