import type { ReactNode } from 'react';

export interface GamePanelProps {
  variant?: 'default' | 'hero' | 'featured' | 'purple';
  className?: string;
  children: ReactNode;
}

export function GamePanel({ variant = 'default', className = '', children }: GamePanelProps) {
  const classes = [
    'mm-panel',
    variant !== 'default' ? `mm-panel--${variant}` : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return <section className={classes}>{children}</section>;
}

export interface GamePictureProps {
  src: string;
  webpSrc?: string | undefined;
  avifSrc?: string | undefined;
  alt: string;
  width?: number | undefined;
  height?: number | undefined;
  className?: string | undefined;
  eager?: boolean | undefined;
}

export function GamePicture({
  src,
  webpSrc,
  avifSrc,
  alt,
  width,
  height,
  className = '',
  eager = false,
}: GamePictureProps) {
  const stem = src.replace(/\.(png|webp|avif)$/i, '');
  const resolvedAvif = avifSrc ?? `${stem}.avif`;
  const resolvedWebp = webpSrc ?? `${stem}.webp`;
  const resolvedPng = src.endsWith('.png') ? src : `${stem}.png`;

  return (
    <picture className={className} style={{ display: 'block', width: '100%', height: '100%' }}>
      <source srcSet={resolvedAvif} type="image/avif" />
      <source srcSet={resolvedWebp} type="image/webp" />
      <img
        src={resolvedPng}
        alt={alt}
        width={width}
        height={height}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
      />
    </picture>
  );
}
