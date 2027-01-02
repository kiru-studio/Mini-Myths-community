import type { NewsCategory, SupportedLocale } from '@minimyths/contracts';
import { GameButton, GamePanel, GamePicture } from '@minimyths/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { adminFetch } from '../api.js';

interface AnnouncementRow {
  id: string;
  slug: string;
  category: NewsCategory;
  title: string;
  summary: string;
  body_markdown: string;
  hero_image_base: string;
  hero_accent: string;
  pinned: boolean;
  priority: number;
  translations: Record<string, { title?: string; summary?: string; bodyMarkdown?: string }>;
  workflow_state: string;
  previous_revision: Record<string, unknown> | null;
  scheduled_for: string | null;
  expires_at: string | null;
}

const BANNER_OPTIONS = [
  '/assets/banner_age_of_myths.png',
  '/assets/banner_balance_update.png',
  '/assets/banner_season_one.png',
  '/assets/banner_united_pantheons.png',
];

export function AnnouncementsSection({ onNotify }: { onNotify: (msg: string) => void }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'announcements'],
    queryFn: () => adminFetch<{ announcements: AnnouncementRow[] }>('/v1/admin/announcements'),
  });

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState<NewsCategory>('update');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [bodyMarkdown, setBodyMarkdown] = useState('');
  const [heroImageUrl, setHeroImageUrl] = useState('/assets/banner_age_of_myths.png');
  const [heroAccent, setHeroAccent] = useState('#2f6cc0');
  const [pinned, setPinned] = useState(false);
  const [priority, setPriority] = useState(150);
  const [previewLocale, setPreviewLocale] = useState<SupportedLocale>('en');
  const [esTitle, setEsTitle] = useState('');
  const [esSummary, setEsSummary] = useState('');

  const loadForEdit = (row: AnnouncementRow) => {
    setEditingId(row.id);
    setSlug(row.slug);
    setCategory(row.category);
    setTitle(row.title);
    setSummary(row.summary);
    setBodyMarkdown(row.body_markdown);
    setHeroImageUrl(`${row.hero_image_base}.png`);
    setHeroAccent(row.hero_accent);
    setPinned(row.pinned);
    setPriority(row.priority);
    setEsTitle(row.translations?.es?.title ?? '');
    setEsSummary(row.translations?.es?.summary ?? '');
  };

  const resetForm = () => {
    setEditingId(undefined);
    setSlug('');
    setCategory('update');
    setTitle('');
    setSummary('');
    setBodyMarkdown('');
    setHeroImageUrl('/assets/banner_age_of_myths.png');
    setHeroAccent('#2f6cc0');
    setPinned(false);
    setPriority(150);
    setEsTitle('');
    setEsSummary('');
  };

  const handleSave = async () => {
    try {
      const translations: Record<string, { title: string; summary: string; bodyMarkdown: string }> = {};
      if (esTitle.trim() && esSummary.trim()) {
        translations.es = {
          title: esTitle.trim(),
          summary: esSummary.trim(),
          bodyMarkdown: bodyMarkdown.trim(),
        };
      }
      await adminFetch('/v1/admin/announcements', {
        method: 'POST',
        body: {
          id: editingId,
          slug: slug.trim(),
          category,
          title: title.trim(),
          summary: summary.trim(),
          bodyMarkdown: bodyMarkdown.trim(),
          heroImageUrl,
          heroAccent,
          pinned,
          priority: Number(priority),
          translations,
        },
      });
      await qc.invalidateQueries({ queryKey: ['admin', 'announcements'] });
      onNotify(editingId ? 'Announcement draft updated (previous revision saved).' : 'Announcement draft created.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handleWorkflow = async (
    id: string,
    action: 'submit_review' | 'approve' | 'schedule' | 'publish' | 'archive' | 'rollback'
  ) => {
    try {
      await adminFetch(`/v1/admin/announcements/${id}/workflow`, {
        method: 'POST',
        body: { action },
      });
      await qc.invalidateQueries({ queryKey: ['admin', 'announcements'] });
      onNotify(`Workflow action "${action}" completed.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Workflow failed');
    }
  };

  const previewTitle = previewLocale === 'es' && esTitle ? esTitle : title || 'ANNOUNCEMENT PREVIEW';
  const previewSummary =
    previewLocale === 'es' && esSummary
      ? esSummary
      : summary || 'Real-time preview rendered using the production player UI components.';

  return (
    <div className="lo-split">
      <div className="lo-card">
        <div className="lo-row lo-between">
          <h2 style={{ margin: 0, fontSize: 18 }}>
            {editingId ? 'Edit Announcement' : 'Create Announcement Draft'}
          </h2>
          {editingId && (
            <button type="button" className="lo-btn" onClick={resetForm}>
              New Draft
            </button>
          )}
        </div>

        <div className="lo-row">
          <label className="lo-label" style={{ flex: 1 }}>
            Slug
            <input
              className="lo-input"
              data-testid="admin-ann-slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="season-2-preview"
            />
          </label>
          <label className="lo-label" style={{ width: 150 }}>
            Category
            <select
              className="lo-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as NewsCategory)}
            >
              <option value="update">update</option>
              <option value="patch_notes">patch_notes</option>
              <option value="sneak_peek">sneak_peek</option>
              <option value="balance">balance</option>
              <option value="season">season</option>
              <option value="service">service</option>
            </select>
          </label>
        </div>

        <label className="lo-label">
          Title (English)
          <input
            className="lo-input"
            data-testid="admin-ann-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="NEW SEASON ARRIVES"
          />
        </label>

        <label className="lo-label">
          Summary (English)
          <input
            className="lo-input"
            data-testid="admin-ann-summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Short carousel summary..."
          />
        </label>

        <label className="lo-label">
          Body Markdown
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
            <button
              type="button"
              className="lo-btn"
              onClick={() =>
                setBodyMarkdown((prev) =>
                  `${prev ? prev + '\n\n' : ''}::balance[hercules|BUFF|Base Health|health|850 -> 980 (+15%)|Developer explanation...]`
                )
              }
            >
              + Balance Card
            </button>
            <button
              type="button"
              className="lo-btn"
              onClick={() =>
                setBodyMarkdown((prev) => `${prev ? prev + '\n\n' : ''}> [!DEV] Developer insight here...`)
              }
            >
              + Dev Note
            </button>
            <button
              type="button"
              className="lo-btn"
              onClick={() =>
                setBodyMarkdown((prev) =>
                  `${prev ? prev + '\n\n' : ''}| Hero / Tier | Detail |\n| --- | --- |\n| Item | Value |`
                )
              }
            >
              + Table
            </button>
          </div>
          <textarea
            className="lo-textarea"
            data-testid="admin-ann-body"
            value={bodyMarkdown}
            onChange={(e) => setBodyMarkdown(e.target.value)}
            placeholder="Full announcement body (supports ## headings, tables, > [!DEV], ![img](/assets/...), ::balance[...])..."
          />
        </label>

        <div className="lo-row">
          <label className="lo-label" style={{ flex: 1 }}>
            Hero Banner Artwork
            <select
              className="lo-select"
              value={heroImageUrl}
              onChange={(e) => setHeroImageUrl(e.target.value)}
            >
              {BANNER_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
          <label className="lo-label" style={{ width: 110 }}>
            Priority
            <input
              type="number"
              className="lo-input"
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
            />
          </label>
          <label className="lo-row" style={{ fontSize: 13, paddingTop: 18 }}>
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            Pinned
          </label>
        </div>

        <div className="lo-row">
          <label className="lo-label" style={{ flex: 1 }}>
            Spanish Title (Optional Localization)
            <input className="lo-input" value={esTitle} onChange={(e) => setEsTitle(e.target.value)} />
          </label>
          <label className="lo-label" style={{ flex: 1 }}>
            Spanish Summary
            <input className="lo-input" value={esSummary} onChange={(e) => setEsSummary(e.target.value)} />
          </label>
        </div>

        <button
          type="button"
          className="lo-btn lo-btn--primary"
          data-testid="admin-ann-save"
          onClick={() => void handleSave()}
        >
          Save Draft
        </button>

        <h3 style={{ margin: '10px 0 0', fontSize: 15 }}>Managed Announcements</h3>
        {isLoading ? (
          <p>Loading announcements...</p>
        ) : (
          <table className="lo-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>State</th>
                <th>Workflow Actions</th>
              </tr>
            </thead>
            <tbody>
              {(data?.announcements ?? []).map((row) => (
                <tr key={row.id} data-testid={`admin-ann-row-${row.slug}`}>
                  <td>
                    <strong>{row.title}</strong>
                    <div style={{ color: '#93a7c8', fontSize: 11 }}>
                      /{row.slug} · {row.category} {row.pinned ? '· ★ Pinned' : ''}
                    </div>
                  </td>
                  <td>
                    <span
                      className={`lo-badge ${
                        row.workflow_state === 'published'
                          ? 'lo-badge--published'
                          : 'lo-badge--draft'
                      }`}
                    >
                      {row.workflow_state}
                    </span>
                  </td>
                  <td>
                    <div className="lo-actions-row">
                      <button type="button" className="lo-btn" onClick={() => loadForEdit(row)}>
                        Edit
                      </button>
                      {row.workflow_state !== 'published' && (
                        <button
                          type="button"
                          className="lo-btn lo-btn--success"
                          data-testid={`admin-ann-publish-${row.slug}`}
                          onClick={() => void handleWorkflow(row.id, 'publish')}
                        >
                          Publish
                        </button>
                      )}
                      {row.workflow_state === 'published' && (
                        <button
                          type="button"
                          className="lo-btn"
                          onClick={() => void handleWorkflow(row.id, 'archive')}
                        >
                          Archive
                        </button>
                      )}
                      {row.previous_revision && (
                        <button
                          type="button"
                          className="lo-btn lo-btn--danger"
                          data-testid={`admin-ann-rollback-${row.slug}`}
                          onClick={() => void handleWorkflow(row.id, 'rollback')}
                        >
                          Rollback
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Live Player-Accurate WebView Preview */}
      <div className="lo-card">
        <div className="lo-row lo-between">
          <h3 style={{ margin: 0, fontSize: 15 }}>Player WebView Live Preview</h3>
          <select
            className="lo-select"
            style={{ width: 110 }}
            value={previewLocale}
            onChange={(e) => setPreviewLocale(e.target.value as SupportedLocale)}
          >
            <option value="en">EN</option>
            <option value="es">ES</option>
          </select>
        </div>

        <div className="lo-preview-device" style={{ padding: 14 }}>
          <GamePanel variant="hero">
            <div style={{ position: 'relative', aspectRatio: '16 / 8.5', overflow: 'hidden' }}>
              <GamePicture src={heroImageUrl} alt={previewTitle} />
              {pinned && (
                <span
                  className="mm-badge mm-badge--gold"
                  style={{ position: 'absolute', top: 10, left: 10 }}
                >
                  ★ PINNED
                </span>
              )}
            </div>
            <div style={{ padding: 13, display: 'grid', gap: 8 }}>
              <h3 className="mm-display" style={{ fontSize: 20 }}>
                {previewTitle}
              </h3>
              <p className="mm-muted">{previewSummary}</p>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <GameButton variant="gold" size="sm">
                  READ MORE
                </GameButton>
              </div>
            </div>
          </GamePanel>
        </div>
      </div>
    </div>
  );
}
