import { buildApiApp } from './app.js';

const { app, config, pool } = await buildApiApp();

const shutdown = async () => {
  await app.close();
  await pool.end();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: config.PORT, host: '0.0.0.0' });
console.log(`Mini Myths Community API listening on port ${config.PORT} (${config.APP_ENV})`);
