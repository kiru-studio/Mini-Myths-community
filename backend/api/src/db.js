import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
export function createDbPool(databaseUrl) {
    return new Pool({
        connectionString: databaseUrl,
        max: 15,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
    });
}
export async function withTransaction(pool, fn) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    }
    catch (err) {
        await client.query('ROLLBACK');
        throw err;
    }
    finally {
        client.release();
    }
}
export async function runSqlFile(pool, fileName) {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const sqlPath = path.resolve(__dirname, '../../migrations', fileName);
    const sql = fs.readFileSync(sqlPath, 'utf8');
    await pool.query(sql);
}
//# sourceMappingURL=db.js.map