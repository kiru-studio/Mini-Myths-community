import type { Character } from '@minimyths/contracts';
import { GamePicture } from '@minimyths/ui';
import { unityBridge } from '@minimyths/unity-bridge';
import type { ReactNode } from 'react';

export interface EditorialLabels {
  devNote: string;
  buffTag: string;
  nerfTag: string;
  reworkTag: string;
  watchVideo: string;
  openLink: string;
}

function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith('/assets/')) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

const STAT_ICON_MAP: Record<string, string> = {
  damage: '/assets/stat_damage.png',
  attack: '/assets/stat_damage.png',
  health: '/assets/stat_health.png',
  hp: '/assets/stat_health.png',
  shield: '/assets/stat_health.png',
  speed: '/assets/stat_speed.png',
  energy: '/assets/stat_speed.png',
  range: '/assets/stat_range.png',
  cast: '/assets/stat_range.png',
};

function resolveStatIcon(statName: string, explicitKey?: string): string {
  if (explicitKey && STAT_ICON_MAP[explicitKey.toLowerCase()]) {
    return STAT_ICON_MAP[explicitKey.toLowerCase()]!;
  }
  const low = statName.toLowerCase();
  for (const [k, v] of Object.entries(STAT_ICON_MAP)) {
    if (low.includes(k)) return v;
  }
  return '/assets/stat_damage.png';
}

function renderInlineSpans(
  text: string,
  keyPrefix: string,
  openExternal: (url: string) => void
): ReactNode[] {
  // Supports **bold**, *italic*, `code`, and [label](https://url)
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^)\s]+\))/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={key} className="mm-ed-strong">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={key} className="mm-ed-em">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={key} className="mm-ed-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/.exec(part);
    if (linkMatch && isSafeUrl(linkMatch[2]!)) {
      return (
        <button
          key={key}
          type="button"
          className="mm-ed-inline-link"
          onClick={() => openExternal(linkMatch[2]!)}
        >
          {linkMatch[1]} ↗
        </button>
      );
    }
    return <span key={key}>{part}</span>;
  });
}

export interface EditorialContentProps {
  markdown: string;
  charactersById?: Map<string, Character>;
  labels: EditorialLabels;
  onOpenInternalTab?: (tab: 'news' | 'creators' | 'events') => void;
}

export function EditorialContent({
  markdown,
  charactersById,
  labels,
  onOpenInternalTab,
}: EditorialContentProps) {
  const openExternal = (url: string) => {
    if (!isSafeUrl(url)) return;
    try {
      unityBridge.openExternal(url, 'news');
    } catch {
      // Blocked untrusted URL safely
    }
  };

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const nodes: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i]!;
    const trimmed = raw.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // ::balance[charId|BUFF|Stat Label|statKey|10 -> 12 (+20%)|Developer note]
    const balanceMatch = /^::balance\[([^\]]+)\]$/.exec(trimmed);
    if (balanceMatch) {
      const [charId = '', kind = 'BUFF', statLabel = '', statKey = '', values = '', note = ''] =
        balanceMatch[1]!.split('|').map((s) => s.trim());
      const char = charactersById?.get(charId.toLowerCase());
      const upperKind = kind.toUpperCase();
      const toneClass =
        upperKind === 'NERF'
          ? 'is-nerf'
          : upperKind === 'REWORK'
            ? 'is-rework'
            : 'is-buff';
      const badgeLabel =
        upperKind === 'NERF'
          ? labels.nerfTag
          : upperKind === 'REWORK'
            ? labels.reworkTag
            : labels.buffTag;

      const normalizedValues = values.replace(/\s*->\s*/g, ' → ');
      const valueParts = normalizedValues.split(/(\([+-]?\d+%\))/);

      nodes.push(
        <div key={`bal-${i}`} className={`mm-balance-patch-card ${toneClass}`}>
          <div className="mm-balance-patch-head">
            <div className="mm-balance-patch-hero">
              {char ? (
                <div className="mm-balance-patch-portrait">
                  <GamePicture
                    src={char.portraitUrl}
                    webpSrc={char.portraitWebpUrl}
                    avifSrc={char.portraitAvifUrl}
                    alt={char.name}
                    width={52}
                    height={52}
                    fit="contain"
                  />
                </div>
              ) : null}
              <div className="mm-stack" style={{ gap: 2 }}>
                <span className="mm-balance-patch-name">{char?.name ?? charId.toUpperCase()}</span>
                {char?.mythology && (
                  <span className="mm-balance-patch-meta">
                    {char.mythology} · {char.role}
                  </span>
                )}
              </div>
            </div>
            <span className={`mm-patch-pill ${toneClass}`}>{badgeLabel}</span>
          </div>

          <div className="mm-balance-stat-row">
            <img
              src={`${resolveStatIcon(statLabel, statKey)}?v=20270101a`}
              alt=""
              width={24}
              height={24}
              style={{ objectFit: 'contain', flexShrink: 0 }}
            />
            <span className="mm-balance-stat-label">{statLabel}</span>
            <span className="mm-balance-stat-val">
              {valueParts.map((vp, idx) =>
                vp.startsWith('(') && vp.endsWith(')') ? (
                  <span key={idx} className={`mm-balance-delta ${toneClass}`}>
                    {vp}
                  </span>
                ) : (
                  <span key={idx}>{vp}</span>
                )
              )}
            </span>
          </div>

          {note && <p className="mm-balance-patch-note">{note}</p>}
        </div>
      );
      i++;
      continue;
    }

    // ::video[Title|/assets/thumb.png|https://...]
    const videoMatch = /^::video\[([^\]]+)\]$/.exec(trimmed);
    if (videoMatch) {
      const [title = '', thumbUrl = '/assets/creator_featured_guide.png', videoUrl = ''] =
        videoMatch[1]!.split('|').map((s) => s.trim());
      if (isSafeUrl(thumbUrl) && isSafeUrl(videoUrl)) {
        nodes.push(
          <button
            key={`vid-${i}`}
            type="button"
            className="mm-ed-video-card"
            onClick={() => openExternal(videoUrl)}
          >
            <div className="mm-ed-video-thumb">
              <GamePicture src={thumbUrl} alt={title} />
              <span className="mm-ed-play-pill">▶</span>
            </div>
            <div className="mm-row mm-between mm-ed-video-foot">
              <span className="mm-ed-video-title">{title}</span>
              <span className="mm-ed-video-cta">{labels.watchVideo} ↗</span>
            </div>
          </button>
        );
      }
      i++;
      continue;
    }

    // ::cta[Button Label|tab:events or https://...]
    const ctaMatch = /^::cta\[([^\]]+)\]$/.exec(trimmed);
    if (ctaMatch) {
      const [ctaLabel = labels.openLink, target = ''] = ctaMatch[1]!.split('|').map((s) => s.trim());
      if (target.startsWith('tab:') && onOpenInternalTab) {
        const dest = target.slice(4) as 'news' | 'creators' | 'events';
        nodes.push(
          <button
            key={`cta-${i}`}
            type="button"
            className="mm-ed-cta-btn"
            onClick={() => onOpenInternalTab(dest)}
          >
            <span>{ctaLabel}</span>
            <span>→</span>
          </button>
        );
      } else if (isSafeUrl(target)) {
        nodes.push(
          <button
            key={`cta-${i}`}
            type="button"
            className="mm-ed-cta-btn"
            onClick={() => openExternal(target)}
          >
            <span>{ctaLabel}</span>
            <span>↗</span>
          </button>
        );
      }
      i++;
      continue;
    }

    // Standalone image ![Caption](/assets/...)
    const imgMatch = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(trimmed);
    if (imgMatch && isSafeUrl(imgMatch[2]!)) {
      const caption = imgMatch[1]?.trim() ?? '';
      nodes.push(
        <figure key={`img-${i}`} className="mm-ed-figure">
          <div className="mm-ed-figure-media">
            <GamePicture src={imgMatch[2]!} alt={caption || 'Article visual'} />
          </div>
          {caption && <figcaption className="mm-ed-caption">{caption}</figcaption>}
        </figure>
      );
      i++;
      continue;
    }

    // Headings
    if (trimmed.startsWith('### ')) {
      nodes.push(
        <h4 key={`h3-${i}`} className="mm-ed-h3">
          {renderInlineSpans(trimmed.slice(4), `h3-${i}`, openExternal)}
        </h4>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      nodes.push(
        <h3 key={`h2-${i}`} className="mm-ed-h2">
          {renderInlineSpans(trimmed.slice(3), `h2-${i}`, openExternal)}
        </h3>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      nodes.push(
        <h2 key={`h1-${i}`} className="mm-ed-h1">
          {renderInlineSpans(trimmed.slice(2), `h1-${i}`, openExternal)}
        </h2>
      );
      i++;
      continue;
    }

    // Blockquote / Developer Callout
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      let isDevNote = false;
      while (i < lines.length && lines[i]!.trim().startsWith('>')) {
        let q = lines[i]!.trim().slice(1).trim();
        if (q.startsWith('[!DEV]')) {
          isDevNote = true;
          q = q.slice(6).trim();
        }
        if (q) quoteLines.push(q);
        i++;
      }
      nodes.push(
        <aside key={`q-${i}`} className={`mm-ed-callout ${isDevNote ? 'is-dev' : ''}`}>
          {isDevNote && <span className="mm-ed-callout-tag">{labels.devNote}</span>}
          <p className="mm-ed-callout-text">
            {renderInlineSpans(quoteLines.join(' '), `q-${i}`, openExternal)}
          </p>
        </aside>
      );
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1]!.trim())) {
      const parseRow = (rowLine: string) =>
        rowLine
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(trimmed);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('|')) {
        rows.push(parseRow(lines[i]!));
        i++;
      }
      nodes.push(
        <div key={`tbl-${i}`} className="mm-ed-table-wrap">
          <table className="mm-ed-table">
            <thead>
              <tr>
                {headers.map((h, cIdx) => (
                  <th key={cIdx}>{renderInlineSpans(h, `th-${i}-${cIdx}`, openExternal)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {r.map((cell, cIdx) => (
                    <td key={cIdx}>{renderInlineSpans(cell, `td-${i}-${rIdx}-${cIdx}`, openExternal)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Unordered list
    if (/^[-*] /.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*] /.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().slice(2).trim());
        i++;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="mm-ed-list">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineSpans(item, `li-${i}-${idx}`, openExternal)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i]!.trim())) {
        items.push(lines[i]!.trim().replace(/^\d+\.\s/, '').trim());
        i++;
      }
      nodes.push(
        <ol key={`ol-${i}`} className="mm-ed-list is-ordered">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineSpans(item, `oli-${i}-${idx}`, openExternal)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Default paragraph block (collect contiguous non-empty, non-block lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i]!.trim();
      if (
        !cur ||
        cur.startsWith('#') ||
        cur.startsWith('>') ||
        cur.startsWith('|') ||
        cur.startsWith('![') ||
        cur.startsWith('::') ||
        /^[-*] /.test(cur) ||
        /^\d+\.\s/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i++;
    }
    nodes.push(
      <p key={`p-${i}`} className="mm-ed-p">
        {renderInlineSpans(paraLines.join(' '), `p-${i}`, openExternal)}
      </p>
    );
  }

  return <div className="mm-editorial-body">{nodes}</div>;
}
