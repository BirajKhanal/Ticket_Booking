import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';

import { AppError } from '../lib/errors.js';

// Auth is mocked
const userIdSchema = z
	.string()
	.trim()
	.min(1)
	.max(64)
	.regex(/^[\w-]+$/);

export const requireUser = (req: Request, res: Response, next: NextFunction) => {
	const parsed = userIdSchema.safeParse(req.header('X-User-Id'));
	if (!parsed.success) {
		throw new AppError('Missing or invalid X-User-Id header', 401, 'UNAUTHENTICATED');
	}
	res.locals.userId = parsed.data;
	next();
};
