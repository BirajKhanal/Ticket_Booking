import { Router, type Request, type Response } from 'express';

import { pool } from '../db/pool.js';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
	try {
		await pool.query('SELECT 1');
		res.json({ ok: true, db: 'up' });
	} catch {
		res.status(503).json({ ok: false, db: 'down' });
	}
});

export const healthRouter = router;
