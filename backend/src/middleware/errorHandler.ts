import { type ErrorRequestHandler, type Request, type Response, type NextFunction } from 'express';

import { AppError } from '../lib/errors.js';

export const notFoundHandler = (_req: Request, _res: Response, next: NextFunction) => {
	next(new AppError('Route not found', 404, 'NOT_FOUND'));
};

// routes and services just throw. This decides what client sees
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
	if (err instanceof AppError) {
		return res.status(err.status).json({
			error: {
				code: err.code,
				message: err.message,
			},
		});
	}

	if (err?.type === 'entity.parse.failed') {
		return res.status(400).json({
			error: {
				code: 'INVALID_JSON',
				message: 'Request body is not valid JSON',
			},
		});
	}

	console.error(err);

	return res.status(500).json({
		error: {
			code: 'INTERNAL',
			message: 'Something went wrong',
		},
	});
};
