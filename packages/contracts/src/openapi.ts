import { z } from 'zod';
import {
  ActivePollResponseSchema,
  AnalyticsEventRequestSchema,
  AnnouncementDetailSchema,
  BalanceReportsResponseSchema,
  BalanceVoteStatusSchema,
  BootstrapResponseSchema,
  ClaimMilestoneRequestSchema,
  ClaimMilestoneResponseSchema,
  CreatorVideosResponseSchema,
  FeaturedCreatorResponseSchema,
  FeedbackRequestSchema,
  FeedbackResponseSchema,
  MarkNotificationReadRequestSchema,
  NewsListResponseSchema,
  NotificationSummarySchema,
  PlayerContributionResponseSchema,
  PollArchiveResponseSchema,
  RedeemCodeRequestSchema,
  RedeemCodeResponseSchema,
  RosterResponseSchema,
  SeasonalEventResponseSchema,
  SessionExchangeRequestSchema,
  SessionExchangeResponseSchema,
  SubmitBalanceVoteRequestSchema,
  SubmitPollVoteRequestSchema,
  WeeklyCalendarResponseSchema,
} from './community.js';
import { ApiErrorSchema } from './common.js';

function schemaToOpenApi(schema: z.ZodTypeAny): Record<string, unknown> {
  try {
    return z.toJSONSchema(schema) as Record<string, unknown>;
  } catch {
    return { type: 'object' };
  }
}

export function buildOpenApiDocument(): Record<string, unknown> {
  const errRef = { $ref: '#/components/schemas/ApiError' };
  const jsonResponse = (desc: string, schemaName: string) => ({
    description: desc,
    content: {
      'application/json': {
        schema: { $ref: `#/components/schemas/${schemaName}` },
      },
    },
  });

  const errorResponses = {
    '400': { description: 'Validation error', content: { 'application/json': { schema: errRef } } },
    '401': { description: 'Unauthorized', content: { 'application/json': { schema: errRef } } },
    '429': { description: 'Rate limit exceeded', content: { 'application/json': { schema: errRef } } },
  };

  return {
    openapi: '3.1.0',
    info: {
      title: 'Mini Myths Community Production API',
      version: '1.0.0',
      description:
        'Versioned REST API for Mini Myths Community WebView, LiveOps portal, and authoritative game economy integration.',
    },
    servers: [
      { url: '/api', description: 'Same-origin Community API' },
      { url: 'http://127.0.0.1:4000', description: 'Local development API' },
    ],
    components: {
      securitySchemes: {
        SessionCookie: { type: 'apiKey', in: 'cookie', name: 'mm_session' },
        CsrfHeader: { type: 'apiKey', in: 'header', name: 'x-csrf-token' },
        AdminBearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
      schemas: {
        ApiError: schemaToOpenApi(ApiErrorSchema),
        SessionExchangeRequest: schemaToOpenApi(SessionExchangeRequestSchema),
        SessionExchangeResponse: schemaToOpenApi(SessionExchangeResponseSchema),
        BootstrapResponse: schemaToOpenApi(BootstrapResponseSchema),
        NewsListResponse: schemaToOpenApi(NewsListResponseSchema),
        AnnouncementDetail: schemaToOpenApi(AnnouncementDetailSchema),
        RosterResponse: schemaToOpenApi(RosterResponseSchema),
        BalanceVoteStatus: schemaToOpenApi(BalanceVoteStatusSchema),
        SubmitBalanceVoteRequest: schemaToOpenApi(SubmitBalanceVoteRequestSchema),
        BalanceReportsResponse: schemaToOpenApi(BalanceReportsResponseSchema),
        ActivePollResponse: schemaToOpenApi(ActivePollResponseSchema),
        SubmitPollVoteRequest: schemaToOpenApi(SubmitPollVoteRequestSchema),
        PollArchiveResponse: schemaToOpenApi(PollArchiveResponseSchema),
        FeaturedCreatorResponse: schemaToOpenApi(FeaturedCreatorResponseSchema),
        CreatorVideosResponse: schemaToOpenApi(CreatorVideosResponseSchema),
        SeasonalEventResponse: schemaToOpenApi(SeasonalEventResponseSchema),
        PlayerContributionResponse: schemaToOpenApi(PlayerContributionResponseSchema),
        ClaimMilestoneRequest: schemaToOpenApi(ClaimMilestoneRequestSchema),
        ClaimMilestoneResponse: schemaToOpenApi(ClaimMilestoneResponseSchema),
        WeeklyCalendarResponse: schemaToOpenApi(WeeklyCalendarResponseSchema),
        RedeemCodeRequest: schemaToOpenApi(RedeemCodeRequestSchema),
        RedeemCodeResponse: schemaToOpenApi(RedeemCodeResponseSchema),
        FeedbackRequest: schemaToOpenApi(FeedbackRequestSchema),
        FeedbackResponse: schemaToOpenApi(FeedbackResponseSchema),
        NotificationSummary: schemaToOpenApi(NotificationSummarySchema),
        MarkNotificationReadRequest: schemaToOpenApi(MarkNotificationReadRequestSchema),
        AnalyticsEventRequest: schemaToOpenApi(AnalyticsEventRequestSchema),
      },
    },
    paths: {
      '/v1/session/exchange': {
        post: {
          summary: 'Exchange single-use native session grant for Community session',
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SessionExchangeRequest' } },
            },
          },
          responses: { '200': jsonResponse('Session established', 'SessionExchangeResponse'), ...errorResponses },
        },
      },
      '/v1/bootstrap': {
        get: {
          summary: 'Fetch player context, feature flags, links, and notification summary',
          responses: { '200': jsonResponse('Bootstrap payload', 'BootstrapResponse') },
        },
      },
      '/v1/news': {
        get: {
          summary: 'Fetch carousel and paginated announcements',
          responses: { '200': jsonResponse('News list', 'NewsListResponse') },
        },
      },
      '/v1/news/{id}': {
        get: {
          summary: 'Fetch localized announcement details',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': jsonResponse('Announcement detail', 'AnnouncementDetail'), ...errorResponses },
        },
      },
      '/v1/roster': {
        get: {
          summary: 'Fetch eligible Myths and Champions character roster',
          responses: { '200': jsonResponse('Roster list', 'RosterResponse') },
        },
      },
      '/v1/balance-votes/today': {
        get: {
          summary: 'Get daily Buff/Nerf voting status (no current-month aggregates exposed)',
          responses: { '200': jsonResponse('Daily vote status', 'BalanceVoteStatus') },
        },
      },
      '/v1/balance-votes': {
        post: {
          summary: 'Submit daily Buff and Nerf vote (enforced once per player per UTC day)',
          security: [{ SessionCookie: [], CsrfHeader: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SubmitBalanceVoteRequest' } },
            },
          },
          responses: { '200': jsonResponse('Recorded daily vote', 'BalanceVoteStatus'), ...errorResponses },
        },
      },
      '/v1/balance-reports': {
        get: {
          summary: 'Fetch published completed monthly balance reports newest-first',
          responses: { '200': jsonResponse('Published monthly reports', 'BalanceReportsResponse') },
        },
      },
      '/v1/polls/active': {
        get: {
          summary: 'Fetch active community poll (counts hidden until player votes)',
          responses: { '200': jsonResponse('Active poll', 'ActivePollResponse') },
        },
      },
      '/v1/polls/{id}/vote': {
        post: {
          summary: 'Submit vote for active community poll',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/SubmitPollVoteRequest' } },
            },
          },
          responses: { '200': jsonResponse('Updated poll with results', 'ActivePollResponse'), ...errorResponses },
        },
      },
      '/v1/polls/archive': {
        get: {
          summary: 'Fetch completed historical community poll results',
          responses: { '200': jsonResponse('Archived polls', 'PollArchiveResponse') },
        },
      },
      '/v1/creators/featured': {
        get: {
          summary: 'Fetch featured creator video',
          responses: { '200': jsonResponse('Featured creator video', 'FeaturedCreatorResponse') },
        },
      },
      '/v1/creators/videos': {
        get: {
          summary: 'Fetch filtered and cursor-paginated curated creator videos',
          responses: { '200': jsonResponse('Creator video feed', 'CreatorVideosResponse') },
        },
      },
      '/v1/events/community': {
        get: {
          summary: 'Fetch seasonal community challenge, global progress, and milestones',
          responses: { '200': jsonResponse('Seasonal community event', 'SeasonalEventResponse') },
        },
      },
      '/v1/events/contribution': {
        get: {
          summary: 'Fetch authenticated player verified duel contribution and eligibility',
          responses: { '200': jsonResponse('Player contribution', 'PlayerContributionResponse') },
        },
      },
      '/v1/milestones/{id}/claim': {
        post: {
          summary: 'Idempotently claim eligible community milestone reward via game economy',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: false,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ClaimMilestoneRequest' } },
            },
          },
          responses: { '200': jsonResponse('Claim receipt', 'ClaimMilestoneResponse'), ...errorResponses },
        },
      },
      '/v1/events/calendar': {
        get: {
          summary: 'Fetch season-wide weekly event schedule',
          responses: { '200': jsonResponse('Weekly event calendar', 'WeeklyCalendarResponse') },
        },
      },
      '/v1/redeem': {
        post: {
          summary: 'Validate and grant promotional code via game economy',
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/RedeemCodeRequest' } },
            },
          },
          responses: { '200': jsonResponse('Code redeemed', 'RedeemCodeResponse'), ...errorResponses },
        },
      },
      '/v1/feedback': {
        post: {
          summary: 'Submit categorized bug report or player feedback',
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/FeedbackRequest' } },
            },
          },
          responses: { '201': jsonResponse('Report acknowledged', 'FeedbackResponse'), ...errorResponses },
        },
      },
      '/v1/notifications': {
        get: {
          summary: 'Fetch independent tab notification states',
          responses: { '200': jsonResponse('Notification summary', 'NotificationSummary') },
        },
      },
      '/v1/notifications/read': {
        post: {
          summary: 'Mark specific announcement or video notification as acknowledged',
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/MarkNotificationReadRequest' } },
            },
          },
          responses: { '200': jsonResponse('Updated summary', 'NotificationSummary'), ...errorResponses },
        },
      },
      '/v1/analytics/events': {
        post: {
          summary: 'Ingest privacy-conscious Community engagement event',
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/AnalyticsEventRequest' } },
            },
          },
          responses: { '202': { description: 'Accepted' } },
        },
      },
    },
  };
}
