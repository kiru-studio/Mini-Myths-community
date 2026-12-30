import { loadConfig } from './config.js';
import { createDbPool, runSqlFile } from './db.js';

const config = loadConfig();
const pool = createDbPool(config.DATABASE_URL);
try {
  await runSqlFile(pool, '001_init.sql');
  console.log('Applied 001_init.sql successfully.');
} finally {
  await pool.end();
}
