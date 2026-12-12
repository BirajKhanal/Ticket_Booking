import pg from 'pg';
import { config } from '../config.js';

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10,
  connectionTimeoutMillis: 2_000,
  idleTimeoutMillis: 30_000,
});

// Without this listener, an idle client dropping (e.g. DB restart) crashes the process.
pool.on('error', (err) => {
  console.error(`Idle database client error: ${err.message}`);
});
