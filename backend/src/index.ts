import express, { type Express, type Request, type Response } from 'express';
import { config } from './config.js';
import { pool } from './db/pool.js';

const app: Express = express();

app.get('/api/health', async (_req: Request, res: Response) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: 'up' });
  } catch {
    res.status(503).json({ ok: false, db: 'down' });
  }
});

const server = app.listen(config.port, (error) => {
  if (error) {
    console.error(error);
    process.exit(1);
  }
  console.log(`API listening on http://localhost:${config.port}`);
});

function shutdown(signal: NodeJS.Signals) {
  console.log(`${signal} received, shutting down`);

  // Force exit if in-flight requests don't finish in time.
  setTimeout(() => process.exit(1), 10_000).unref();

  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
