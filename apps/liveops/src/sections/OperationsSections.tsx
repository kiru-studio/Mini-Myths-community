import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { adminFetch } from '../api.js';

export function BalanceAnalyticsSection({ onNotify }: { onNotify: (m: string) => void }) {
  const qc = useQueryClient();
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [publishMonth, setPublishMonth] = useState(() => {
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() - 1);
    return d.toISOString().slice(0, 7);
  });
  const [devSummary, setDevSummary] = useState('');

  const { data, error } = useQuery({
    queryKey: ['admin', 'balance-analytics', monthKey],
    queryFn: () =>
      adminFetch<{
        monthKey: string;
        uniqueVoters: number;
        totalVotes: number;
        buffBreakdown: Array<{ character_id: string; name: string; role: string; votes: number }>;
        nerfBreakdown: Array<{ character_id: string; name: string; role: string; votes: number }>;
        reports: Array<{ id: string; month_key: string; month_label: string; total_unique_voters: number; workflow_state: string }>;
      }>(`/v1/admin/balance-analytics?monthKey=${encodeURIComponent(monthKey)}`),
  });

  if (error) {
    return (
      <div className="lo-card">
        <p style={{ color: '#ff9ea5' }}>{(error as Error).message}</p>
      </div>
    );
  }

  return (
    <div className="lo-card">
      <div className="lo-row lo-between">
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>Private Balance Voting Telemetry</h2>
          <p style={{ margin: '4px 0 0', color: '#93a7c8', fontSize: 13 }}>
            Strictly hidden from players until month completion and explicit archive publication.
          </p>
        </div>
        <input
          type="month"
          className="lo-input"
          style={{ width: 170 }}
          value={monthKey}
          onChange={(e) => setMonthKey(e.target.value)}
        />
      </div>

      <div className="lo-grid-stats">
        <div className="lo-stat">
          <small>Unique Monthly Voters</small>
          <strong>{data?.uniqueVoters ?? 0}</strong>
        </div>
        <div className="lo-stat">
          <small>Total Daily Submissions</small>
          <strong>{data?.totalVotes ?? 0}</strong>
        </div>
      </div>

      <div className="lo-split">
        <div className="lo-card" style={{ background: '#0e1523' }}>
          <h3 style={{ margin: 0, color: '#79f0a7', fontSize: 15 }}>Top Buff Requests</h3>
          <table className="lo-table">
            <thead><tr><th>Character</th><th>Role</th><th>Votes</th></tr></thead>
            <tbody>
              {(data?.buffBreakdown ?? []).map((r) => (
                <tr key={r.character_id}><td>{r.name}</td><td>{r.role}</td><td>{r.votes}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="lo-card" style={{ background: '#0e1523' }}>
          <h3 style={{ margin: 0, color: '#ff9ea5', fontSize: 15 }}>Top Nerf Requests</h3>
          <table className="lo-table">
            <thead><tr><th>Character</th><th>Role</th><th>Votes</th></tr></thead>
            <tbody>
              {(data?.nerfBreakdown ?? []).map((r) => (
                <tr key={r.character_id}><td>{r.name}</td><td>{r.role}</td><td>{r.votes}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="lo-card" style={{ background: '#0e1523' }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>Publish Completed Monthly Archive Report</h3>
        <div className="lo-row">
          <input
            type="month"
            className="lo-input"
            style={{ width: 170 }}
            value={publishMonth}
            onChange={(e) => setPublishMonth(e.target.value)}
          />
          <input
            className="lo-input"
            style={{ flex: 1 }}
            placeholder="Developer commentary for published report..."
            value={devSummary}
            onChange={(e) => setDevSummary(e.target.value)}
          />
          <button
            type="button"
            className="lo-btn lo-btn--primary"
            onClick={async () => {
              try {
                await adminFetch('/v1/admin/balance-reports/publish', {
                  method: 'POST',
                  body: { monthKey: publishMonth, developerSummary: devSummary || undefined },
                });
                await qc.invalidateQueries({ queryKey: ['admin', 'balance-analytics'] });
                onNotify(`Published monthly report for ${publishMonth}.`);
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Publish failed');
              }
            }}
          >
            Publish Report
          </button>
        </div>
      </div>
    </div>
  );
}

export function CreatorsManagerSection({ onNotify }: { onNotify: (m: string) => void }) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin', 'creators'],
    queryFn: () => adminFetch<{ videos: Array<Record<string, unknown>> }>('/v1/admin/creators'),
  });

  const [title, setTitle] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [videoUrl, setVideoUrl] = useState('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  const [channelUrl, setChannelUrl] = useState('https://www.youtube.com/@MiniMythsOfficial');
  const [language, setLanguage] = useState('English');
  const [category, setCategory] = useState<'Guides' | 'Gameplay' | 'Highlights'>('Guides');
  const [isFeatured, setIsFeatured] = useState(false);

  return (
    <div className="lo-card">
      <h2 style={{ margin: 0, fontSize: 18 }}>Curated Creator Videos</h2>
      <div className="lo-row">
        <input className="lo-input" style={{ flex: 1 }} placeholder="Video title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="lo-input" style={{ width: 180 }} placeholder="Creator name" value={creatorName} onChange={(e) => setCreatorName(e.target.value)} />
        <select className="lo-select" style={{ width: 140 }} value={category} onChange={(e) => setCategory(e.target.value as 'Guides')}>
          <option value="Guides">Guides</option>
          <option value="Gameplay">Gameplay</option>
          <option value="Highlights">Highlights</option>
        </select>
        <input className="lo-input" style={{ width: 130 }} placeholder="Language" value={language} onChange={(e) => setLanguage(e.target.value)} />
      </div>
      <div className="lo-row">
        <input className="lo-input" style={{ flex: 1 }} placeholder="HTTPS Video URL" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} />
        <input className="lo-input" style={{ flex: 1 }} placeholder="HTTPS Channel URL" value={channelUrl} onChange={(e) => setChannelUrl(e.target.value)} />
        <label className="lo-row" style={{ fontSize: 13 }}>
          <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
          Featured
        </label>
        <button
          type="button"
          className="lo-btn lo-btn--primary"
          onClick={async () => {
            try {
              await adminFetch('/v1/admin/creators', {
                method: 'POST',
                body: {
                  title,
                  creatorName,
                  videoUrl,
                  creatorChannelUrl: channelUrl,
                  thumbnailUrl: '/assets/creator_featured_guide.png',
                  durationSeconds: 480,
                  language,
                  category,
                  gameVersion: '1.0',
                  isFeatured,
                  workflowState: 'published',
                },
              });
              setTitle('');
              setCreatorName('');
              await qc.invalidateQueries({ queryKey: ['admin', 'creators'] });
              onNotify('Creator video published.');
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Save failed');
            }
          }}
        >
          Add Video
        </button>
      </div>

      <table className="lo-table">
        <thead><tr><th>Title</th><th>Creator</th><th>Lang / Category</th><th>State</th></tr></thead>
        <tbody>
          {(data?.videos ?? []).map((v) => (
            <tr key={String(v.id)}>
              <td>{String(v.title)} {v.is_featured ? <span className="lo-badge lo-badge--draft">Featured</span> : null}</td>
              <td>{String(v.creator_name)}</td>
              <td>{String(v.language)} · {String(v.category)}</td>
              <td><span className="lo-badge lo-badge--published">{String(v.workflow_state)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EventsAndEconomySection({ onNotify }: { onNotify: (m: string) => void }) {
  const qc = useQueryClient();
  const { data: eventsData } = useQuery({
    queryKey: ['admin', 'events'],
    queryFn: () => adminFetch<{ seasons: Array<Record<string, unknown>>; weeks: Array<Record<string, unknown>> }>('/v1/admin/events'),
  });
  const { data: codesData } = useQuery({
    queryKey: ['admin', 'redeem-codes'],
    queryFn: () => adminFetch<{ codes: Array<Record<string, unknown>> }>('/v1/admin/redeem-codes'),
  });

  const [code, setCode] = useState('');
  const [rewardAmount, setRewardAmount] = useState(250);
  const [rewardLabel, setRewardLabel] = useState('250 Gold');

  return (
    <div className="lo-stack" style={{ display: 'grid', gap: 18 }}>
      <div className="lo-card">
        <h2 style={{ margin: 0, fontSize: 18 }}>Seasonal Challenge & Weekly Calendar</h2>
        {(eventsData?.seasons ?? []).map((s) => (
          <div key={String(s.id)} className="lo-stat">
            <small>{String(s.season_name)} · {String(s.season_code)}</small>
            <strong>{String(s.title)} ({Number(s.global_progress).toLocaleString()} / {Number(s.target_count).toLocaleString()})</strong>
            <span style={{ color: '#93a7c8', fontSize: 12 }}>
              Min Eligibility: {String(s.minimum_contribution)} duels · Grace Ends: {new Date(String(s.claim_grace_ends_at)).toLocaleDateString()}
            </span>
          </div>
        ))}
        <table className="lo-table">
          <thead><tr><th>Week</th><th>Title</th><th>Schedule</th><th>Home Screen Key</th></tr></thead>
          <tbody>
            {(eventsData?.weeks ?? []).map((w) => (
              <tr key={String(w.id)}>
                <td>Week {String(w.week_number)}</td>
                <td>{String(w.title)}</td>
                <td>{new Date(String(w.starts_at)).toLocaleDateString()} – {new Date(String(w.ends_at)).toLocaleDateString()}</td>
                <td><code>{String(w.home_screen_key)}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lo-card">
        <h2 style={{ margin: 0, fontSize: 18 }}>Redeem Codes (Economy-Authorized)</h2>
        <div className="lo-row">
          <input className="lo-input" style={{ width: 170 }} placeholder="CODE2026" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <input type="number" className="lo-input" style={{ width: 120 }} value={rewardAmount} onChange={(e) => setRewardAmount(Number(e.target.value))} />
          <input className="lo-input" style={{ flex: 1 }} placeholder="Reward label" value={rewardLabel} onChange={(e) => setRewardLabel(e.target.value)} />
          <button
            type="button"
            className="lo-btn lo-btn--primary"
            onClick={async () => {
              try {
                await adminFetch('/v1/admin/redeem-codes', {
                  method: 'POST',
                  body: {
                    code,
                    rewardType: 'gold',
                    rewardAmount,
                    rewardLabel,
                    maxRedemptions: 10000,
                    expiresAt: null,
                    active: true,
                  },
                });
                setCode('');
                await qc.invalidateQueries({ queryKey: ['admin', 'redeem-codes'] });
                onNotify('Redeem code saved.');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Save failed');
              }
            }}
          >
            Create Code
          </button>
        </div>

        <table className="lo-table">
          <thead><tr><th>Code</th><th>Reward</th><th>Used</th><th>Status</th></tr></thead>
          <tbody>
            {(codesData?.codes ?? []).map((c) => (
              <tr key={String(c.code)}>
                <td><code>{String(c.code)}</code></td>
                <td>{String(c.reward_label)}</td>
                <td>{String(c.redemption_count)} / {c.max_redemptions ? String(c.max_redemptions) : '∞'}</td>
                <td><span className="lo-badge lo-badge--published">{c.active ? 'Active' : 'Disabled'}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FeedbackAndAuditSection({ onNotify }: { onNotify: (m: string) => void }) {
  const qc = useQueryClient();
  const { data: fbData } = useQuery({
    queryKey: ['admin', 'feedback'],
    queryFn: () => adminFetch<{ reports: Array<Record<string, unknown>> }>('/v1/admin/feedback'),
  });
  const { data: auditData } = useQuery({
    queryKey: ['admin', 'audit'],
    queryFn: () => adminFetch<{ logs: Array<Record<string, unknown>> }>('/v1/admin/audit-logs'),
  });
  const { data: cfgData } = useQuery({
    queryKey: ['admin', 'config'],
    queryFn: () => adminFetch<{ feature_flags?: Record<string, boolean> }>('/v1/admin/config'),
  });

  const flags = cfgData?.feature_flags ?? {};

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="lo-card">
        <h2 style={{ margin: 0, fontSize: 18 }}>Feature Flags & Emergency Controls</h2>
        <div className="lo-row">
          {Object.entries(flags).map(([k, val]) => (
            <button
              key={k}
              type="button"
              className={`lo-btn ${val ? 'lo-btn--success' : 'lo-btn--danger'}`}
              onClick={async () => {
                try {
                  await adminFetch('/v1/admin/config', {
                    method: 'PATCH',
                    body: { featureFlags: { [k]: !val } },
                  });
                  await qc.invalidateQueries({ queryKey: ['admin', 'config'] });
                  onNotify(`Toggled ${k} to ${String(!val)}.`);
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'Update failed');
                }
              }}
            >
              {k}: {val ? 'ON' : 'OFF'}
            </button>
          ))}
        </div>
      </div>

      <div className="lo-card">
        <h2 style={{ margin: 0, fontSize: 18 }}>Player Bug Reports & Feedback</h2>
        <table className="lo-table">
          <thead><tr><th>Ref ID</th><th>Category</th><th>Subject & Description</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {(fbData?.reports ?? []).map((r) => (
              <tr key={String(r.id)}>
                <td><code>{String(r.reference_code)}</code></td>
                <td>{String(r.category)}</td>
                <td>
                  <strong>{String(r.subject)}</strong>
                  <div style={{ color: '#93a7c8', fontSize: 12 }}>{String(r.description)}</div>
                </td>
                <td><span className="lo-badge">{String(r.status)}</span></td>
                <td>
                  <button
                    type="button"
                    className="lo-btn"
                    onClick={async () => {
                      await adminFetch(`/v1/admin/feedback/${String(r.id)}`, {
                        method: 'PATCH',
                        body: { status: 'resolved' },
                      });
                      await qc.invalidateQueries({ queryKey: ['admin', 'feedback'] });
                      onNotify(`Marked ${String(r.reference_code)} resolved.`);
                    }}
                  >
                    Resolve
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lo-card">
        <h2 style={{ margin: 0, fontSize: 18 }}>Immutable Administration Audit History</h2>
        <table className="lo-table">
          <thead><tr><th>Timestamp</th><th>Staff</th><th>Action</th><th>Entity</th></tr></thead>
          <tbody>
            {(auditData?.logs ?? []).slice(0, 20).map((l) => (
              <tr key={String(l.id)}>
                <td>{new Date(String(l.created_at)).toLocaleString()}</td>
                <td>{String(l.staff_email)} ({String(l.staff_role)})</td>
                <td><code>{String(l.action)}</code></td>
                <td>{String(l.entity_type)}:{String(l.entity_id).slice(0, 12)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
