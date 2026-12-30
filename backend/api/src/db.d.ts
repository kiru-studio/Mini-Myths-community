import { Pool, type PoolClient } from 'pg';
export declare function createDbPool(databaseUrl: string): Pool;
export declare function withTransaction<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>): Promise<T>;
export declare function runSqlFile(pool: Pool, fileName: string): Promise<void>;
//# sourceMappingURL=db.d.ts.map