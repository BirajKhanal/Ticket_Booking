import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pool } from './pool.js';

const MIGRATIONS_DIR = path.join(import.meta.dirname, 'migrations');

// Session-level lock so that instances starting together never run migrations concurrently.
const MIGRATION_LOCK_KEY = 4_242_001;

export async function migrate(): Promise<void> {
    const client = await pool.connect();
    try {
        await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);

        await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

        const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
        const applied = new Set(rows.map((row) => row.name));

        const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith('.sql')).sort();
        const pending = files.filter((file) => !applied.has(file));

        if (pending.length === 0) {
            console.log('No pending migrations');
            return;
        }

        for (const file of pending) {
            const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
            try {
                await client.query('BEGIN');
                await client.query(sql);
                await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
                await client.query('COMMIT');
                console.log(`Applied ${file}`);
            } catch (err) {
                await client.query('ROLLBACK');
                throw new Error(`Migration ${file} failed`, { cause: err });
            }
        }
    } finally {
        await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]).catch(() => { });
        client.release();
    }
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
    migrate()
        .catch((err) => {
            console.error(err);
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}
