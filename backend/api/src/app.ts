import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { loadConfig, type AppConfig } from './config.js';
import { createDbPool } from './db.js';
import { registerCommunityRoutes } from './modules/community/routes.js';
import { createEconomyAdapter } from './modules/economy/port.js';
import { ensureBootstrapAdmin, registerLiveOpsRoutes } from './modules/liveops/routes.js';

export interface BuildAppOptions {
  config?: AppConfig;
  pool?: Pool;
}

export async function buildApiApp(options: BuildAppOptions = {}): Promise<{
  app: FastifyInstance;
  pool: Pool;
  config: AppConfig;
}> {
  const config = options.config ?? loadConfig();
  const pool = options.pool ?? createDbPool(config.DATABASE_URL);
  const economy = createEconomyAdapter(config);

  const app = Fastify({
    logger: config.NODE_ENV !== 'test',
    trustProxy: true,
  });

  await app.register(cookie);
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'", ...config.allowedOriginsList],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (config.allowedOriginsList.includes(origin)) return cb(null, true);
      return cb(new Error('Origin not allowed by CORS policy'), false);
    },
    credentials: true,
  });

  await app.register(rateLimit, {
    global: true,
    max: 120,
    timeWindow: '1 minute',
  });

  app.get('/health', async (_req, reply) => {
    await pool.query('SELECT 1');
    return reply.send({
      status: 'ok',
      env: config.APP_ENV,
      economyMode: config.GAME_ECONOMY_MODE,
      serverTimeUtc: new Date().toISOString(),
    });
  });

  registerCommunityRoutes(app, pool, config, economy);
  registerLiveOpsRoutes(app, pool, config);

  await ensureBootstrapAdmin(pool, config);

  return { app, pool, config };
}
