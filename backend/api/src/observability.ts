import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

export function extractCorrelationId(req: FastifyRequest): string {
  const header = req.headers['x-correlation-id'];
  if (typeof header === 'string' && header.length >= 6 && header.length <= 128) {
    return header;
  }
  return crypto.randomUUID();
}

export function emitCloudWatchEmf(
  namespace: string,
  metricName: string,
  value: number,
  unit: 'Count' | 'Milliseconds',
  dimensions: Record<string, string> = {}
): void {
  const dimKeys = Object.keys(dimensions);
  const emfPayload = {
    _aws: {
      Timestamp: Date.now(),
      CloudWatchMetrics: [
        {
          Namespace: namespace,
          Dimensions: dimKeys.length > 0 ? [dimKeys] : [[]],
          Metrics: [{ Name: metricName, Unit: unit }],
        },
      ],
    },
    ...dimensions,
    [metricName]: value,
  };
  if (process.env.NODE_ENV !== 'test') {
    console.log(JSON.stringify(emfPayload));
  }
}

export function sendApiError(
  reply: FastifyReply,
  status: number,
  code: string,
  message: string,
  correlationId: string,
  retryable = false,
  details?: Record<string, unknown>
) {
  return reply.code(status).header('x-correlation-id', correlationId).send({
    code,
    message,
    correlationId,
    retryable,
    ...(details ? { details } : {}),
  });
}
