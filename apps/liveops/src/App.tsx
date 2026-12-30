import type { StaffProfile } from '@minimyths/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { adminFetch, getStoredAdminToken, setStoredAdminToken } from './api.js';
import { AnnouncementsSection } from './sections/AnnouncementsSection.js';
import {
  BalanceAnalyticsSection,
  CreatorsManagerSection,
  EventsAndEconomySection,
  FeedbackAndAuditSection,
} from './sections/OperationsSections.js';

type NavSection =
  | 'overview'
  | 'announcements'
  | 'balance'
  | 'polls'
  | 'creators'
  | 'events'
  | 'governance';

export function App() {
  const [hasToken, setHasToken] = useState(Boolean(getStoredAdminToken()));
  const [section, setSection] = useState<NavSection>('overview');
  const [notice, setNotice] = useState<string>('');

  const [email, setEmail] = useState('liveops@minimyths.local');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [loginError, setLoginError] = useState('');

  const meQuery = useQuery({
    queryKey: ['admin', 'me', hasToken],
    enabled: hasToken,
    queryFn: () => adminFetch<StaffProfile>('/v1/admin/me'),
    retry: false,
  });

  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview', hasToken],
    enabled: hasToken && Boolean(meQuery.data),
    queryFn: () =>
      adminFetch<{
        metrics: {
          activePlayers: number;
          balanceVotesToday: number;
          openFeedbackCount: number;
          totalClaimsGranted: number;
          seasonalProgress: { title: string; progress: number; target: number } | null;
        };
        eventsBreakdown: Array<{ eventName: string; count: number }>;
      }>('/v1/admin/overview'),
  });

  const pollsQuery = useQuery({
    queryKey: ['admin', 'polls', section],
    enabled: hasToken && section === 'polls',
    queryFn: () => adminFetch<{ polls: Array<Record<string, unknown>> }>('/v1/admin/polls'),
  });

  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('Greek,Norse,Hindu,Egyptian');

  const handleLogin = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setLoginError('');
    try {
      const res = await adminFetch<{ token: string; staff: StaffProfile }>('/v1/admin/login', {
        method: 'POST',
        body: { email, password, totpCode },
      });
      setStoredAdminToken(res.token);
      setHasToken(true);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  if (!hasToken || meQuery.isError) {
    return (
      <div className="lo-login-wrap">
        <form className="lo-card lo-login-card" onSubmit={(e) => void handleLogin(e)}>
          <h1 style={{ margin: 0, fontSize: 22 }}>MINI MYTHS LIVEOPS</h1>
          <p style={{ margin: 0, color: '#93a7c8', fontSize: 13 }}>
            Private Administration Portal · MFA Required
          </p>
          <label className="lo-label">
            Staff Email
            <input
              className="lo-input"
              data-testid="admin-email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="lo-label">
            Password
            <input
              type="password"
              className="lo-input"
              data-testid="admin-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <label className="lo-label">
            6-Digit Authenticator Code (TOTP)
            <input
              className="lo-input"
              data-testid="admin-totp"
              maxLength={6}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="000000"
            />
          </label>
          {loginError && <p style={{ margin: 0, color: '#ff9ea5', fontSize: 13 }}>{loginError}</p>}
          <button type="submit" className="lo-btn lo-btn--primary" data-testid="admin-login-btn">
            Sign In with MFA
          </button>
        </form>
      </div>
    );
  }

  const staff = meQuery.data;
  const metrics = overviewQuery.data?.metrics;

  return (
    <div className="lo-shell">
      <aside className="lo-sidebar">
        <div className="lo-brand">
          <div>
            <strong style={{ fontSize: 15, display: 'block' }}>MINI MYTHS LIVEOPS</strong>
            <small style={{ color: '#93a7c8' }}>
              {staff?.displayName} · {staff?.role}
            </small>
          </div>
        </div>

        <nav className="lo-nav">
          {(
            [
              ['overview', 'Overview & Analytics'],
              ['announcements', 'News & Localization'],
              ['balance', 'Balance Voting & Reports'],
              ['polls', 'Community Polls'],
              ['creators', 'Creator Videos'],
              ['events', 'Events & Redeem Codes'],
              ['governance', 'Flags, Inbox & Audit'],
            ] as Array<[NavSection, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-testid={`liveops-nav-${id}`}
              className={`lo-nav-btn ${section === id ? 'is-active' : ''}`}
              onClick={() => setSection(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div style={{ marginTop: 'auto' }}>
          <button
            type="button"
            className="lo-btn lo-btn--danger"
            style={{ width: '100%' }}
            onClick={() => {
              setStoredAdminToken(null);
              setHasToken(false);
            }}
          >
            Sign Out
          </button>
        </div>
      </aside>

      <main className="lo-main">
        {notice && (
          <div className="lo-card" style={{ borderColor: '#38c976', padding: '10px 14px' }}>
            <div className="lo-row lo-between">
              <span>{notice}</span>
              <button type="button" className="lo-btn" onClick={() => setNotice('')}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        {section === 'overview' && (
          <div className="lo-card">
            <h2 style={{ margin: 0, fontSize: 19 }}>Live Operations Summary</h2>
            <div className="lo-grid-stats">
              <div className="lo-stat">
                <small>Active Players</small>
                <strong>{metrics?.activePlayers ?? 0}</strong>
              </div>
              <div className="lo-stat">
                <small>Daily Balance Votes (UTC)</small>
                <strong>{metrics?.balanceVotesToday ?? 0}</strong>
              </div>
              <div className="lo-stat">
                <small>Claims Granted</small>
                <strong>{metrics?.totalClaimsGranted ?? 0}</strong>
              </div>
              <div className="lo-stat">
                <small>Open Support Tickets</small>
                <strong>{metrics?.openFeedbackCount ?? 0}</strong>
              </div>
            </div>

            {metrics?.seasonalProgress && (
              <div className="lo-stat">
                <small>Seasonal Challenge</small>
                <strong>
                  {metrics.seasonalProgress.title}: {metrics.seasonalProgress.progress.toLocaleString()} /{' '}
                  {metrics.seasonalProgress.target.toLocaleString()}
                </strong>
              </div>
            )}

            <h3 style={{ margin: '6px 0 0', fontSize: 15 }}>7-Day Product Analytics Events</h3>
            <table className="lo-table">
              <thead><tr><th>Event</th><th>Count</th></tr></thead>
              <tbody>
                {(overviewQuery.data?.eventsBreakdown ?? []).map((ev) => (
                  <tr key={ev.eventName}><td><code>{ev.eventName}</code></td><td>{ev.count}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {section === 'announcements' && <AnnouncementsSection onNotify={setNotice} />}
        {section === 'balance' && <BalanceAnalyticsSection onNotify={setNotice} />}
        {section === 'polls' && (
          <div className="lo-card">
            <h2 style={{ margin: 0, fontSize: 18 }}>Community Polls</h2>
            <div className="lo-row">
              <input
                className="lo-input"
                style={{ flex: 1 }}
                placeholder="Poll question..."
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
              />
              <input
                className="lo-input"
                style={{ flex: 1 }}
                placeholder="Comma-separated options"
                value={pollOptionsText}
                onChange={(e) => setPollOptionsText(e.target.value)}
              />
              <button
                type="button"
                className="lo-btn lo-btn--primary"
                onClick={async () => {
                  await adminFetch('/v1/admin/polls', {
                    method: 'POST',
                    body: {
                      question: pollQuestion,
                      closesAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
                      options: pollOptionsText.split(',').map((s) => s.trim()).filter(Boolean),
                      publishImmediately: true,
                    },
                  });
                  setPollQuestion('');
                  setNotice('Published new community poll.');
                }}
              >
                Publish Poll
              </button>
            </div>
            <table className="lo-table">
              <thead><tr><th>Question</th><th>State</th><th>Closes</th></tr></thead>
              <tbody>
                {(pollsQuery.data?.polls ?? []).map((p) => (
                  <tr key={String(p.id)}>
                    <td>{String(p.question)}</td>
                    <td><span className="lo-badge">{String(p.workflow_state)}</span></td>
                    <td>{new Date(String(p.closes_at)).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {section === 'creators' && <CreatorsManagerSection onNotify={setNotice} />}
        {section === 'events' && <EventsAndEconomySection onNotify={setNotice} />}
        {section === 'governance' && <FeedbackAndAuditSection onNotify={setNotice} />}
      </main>
    </div>
  );
}
