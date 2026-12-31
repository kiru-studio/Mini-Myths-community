import type { NotificationSummary } from '@minimyths/contracts';
import type { Pool } from 'pg';

export async function computeNotificationSummary(
  pool: Pool,
  playerId: string | null
): Promise<NotificationSummary> {
  const [announcementsRes, videosRes, voteRes, pollRes, claimsRes, weeklyRes] = await Promise.all([
    pool.query<{ id: string }>(
      `SELECT a.id
       FROM announcements a
       WHERE a.workflow_state = 'published'
         AND (a.expires_at IS NULL OR a.expires_at > now())
         AND NOT EXISTS (
           SELECT 1 FROM player_notification_reads r
           WHERE r.player_id = $1 AND r.target_type = 'announcement' AND r.target_id = a.id::text
         )
       ORDER BY a.published_at DESC`,
      [playerId ?? '00000000-0000-0000-0000-000000000000']
    ),
    pool.query<{ id: string }>(
      `SELECT v.id
       FROM creator_videos v
       WHERE v.workflow_state = 'published'
         AND v.published_at > now() - interval '7 days'
         AND NOT EXISTS (
           SELECT 1 FROM player_notification_reads r
           WHERE r.player_id = $1 AND r.target_type = 'creator_video' AND r.target_id = v.id::text
         )
       ORDER BY v.published_at DESC`,
      [playerId ?? '00000000-0000-0000-0000-000000000000']
    ),
    playerId
      ? pool.query<{ exists: boolean }>(
          `SELECT EXISTS(
             SELECT 1 FROM balance_votes
             WHERE player_id = $1 AND vote_date_utc = (now() AT TIME ZONE 'UTC')::date
           ) AS exists`,
          [playerId]
        )
      : Promise.resolve({ rows: [{ exists: false }] }),
    playerId
      ? pool.query<{ id: string; voted: boolean }>(
          `SELECT p.id,
                  EXISTS(SELECT 1 FROM poll_votes pv WHERE pv.poll_id = p.id AND pv.player_id = $1) AS voted
           FROM polls p
           WHERE p.workflow_state = 'published' AND p.starts_at <= now() AND p.closes_at > now()
           ORDER BY p.starts_at DESC LIMIT 1`,
          [playerId]
        )
      : pool.query<{ id: string; voted: boolean }>(
          `SELECT id, FALSE AS voted FROM polls
           WHERE workflow_state = 'published' AND starts_at <= now() AND closes_at > now()
           ORDER BY starts_at DESC LIMIT 1`
        ),
    playerId
      ? pool.query<{ id: string }>(
          `SELECT m.id
           FROM seasonal_events e
           JOIN event_milestones m ON m.event_id = e.id
           LEFT JOIN player_event_contributions pec ON pec.event_id = e.id AND pec.player_id = $1
           LEFT JOIN milestone_claims mc ON mc.event_id = e.id AND mc.milestone_id = m.id AND mc.player_id = $1
           WHERE e.workflow_state = 'published'
             AND now() BETWEEN e.starts_at AND e.claim_grace_ends_at
             AND e.global_progress >= m.target_count
             AND COALESCE(pec.total_contribution, 0) >= e.minimum_contribution
             AND mc.id IS NULL`,
          [playerId]
        )
      : Promise.resolve({ rows: [] as { id: string }[] }),
    pool.query<{ exists: boolean }>(
      `SELECT EXISTS(
         SELECT 1 FROM weekly_events
         WHERE workflow_state = 'published' AND now() BETWEEN starts_at AND ends_at
       ) AS exists`
    ),
  ]);

  const unreadAnnouncementIds = playerId ? announcementsRes.rows.map((r) => r.id) : [];
  const newVideoIds = playerId ? videosRes.rows.map((r) => r.id) : [];
  const needsDailyVote = playerId ? !(voteRes.rows[0]?.exists ?? false) : false;
  const hasUnvotedPoll = playerId ? Boolean(pollRes.rows[0] && !pollRes.rows[0].voted) : false;
  const claimableMilestoneIds = claimsRes.rows.map((r) => r.id);
  const hasLiveWeeklyEvent = weeklyRes.rows[0]?.exists ?? false;

  const newsCount = unreadAnnouncementIds.length + (needsDailyVote ? 1 : 0) + (hasUnvotedPoll ? 1 : 0);
  const creatorsCount = newVideoIds.length;
  const eventsCount = claimableMilestoneIds.length;

  return {
    totalUnread: newsCount + creatorsCount + eventsCount,
    hasActionRequired: needsDailyVote || hasUnvotedPoll || claimableMilestoneIds.length > 0,
    tabs: {
      news: {
        unreadCount: newsCount,
        hasActionRequired: needsDailyVote || hasUnvotedPoll,
        unreadAnnouncementIds,
        needsDailyVote,
        hasUnvotedPoll,
      },
      creators: {
        unreadCount: creatorsCount,
        newVideoIds,
      },
      events: {
        unreadCount: eventsCount,
        claimableMilestoneIds,
        hasLiveWeeklyEvent,
      },
    },
  };
}
