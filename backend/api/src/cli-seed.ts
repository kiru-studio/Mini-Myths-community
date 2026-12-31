import { loadConfig } from './config.js';
import { createDbPool, runSqlFile } from './db.js';

const config = loadConfig();
const pool = createDbPool(config.DATABASE_URL);
try {
  await runSqlFile(pool, '002_seed.sql');
  console.log('Applied 002_seed.sql successfully.');
} finally {
  await pool.end();
}
