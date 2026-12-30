import awsLambdaFastify from '@fastify/aws-lambda';
import { buildApiApp } from './app.js';

let cachedProxy: ReturnType<typeof awsLambdaFastify> | null = null;

export async function handler(event: unknown, context: unknown, callback?: unknown) {
  if (!cachedProxy) {
    const { app } = await buildApiApp();
    cachedProxy = awsLambdaFastify(app);
  }
  return cachedProxy(event as never, context as never, callback as never);
}
