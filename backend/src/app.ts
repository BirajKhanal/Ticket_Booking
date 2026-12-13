import express, { type Express } from 'express';

import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRouter, eventsRouter, bookingsRouter } from './routes/index.js';

export const createApp = () => {
	const app: Express = express();

	app.use(express.json());

	app.use('/api/health', healthRouter);
	app.use('/api/events', eventsRouter);
	app.use('/api/bookings', bookingsRouter);

	app.use(notFoundHandler);
	app.use(errorHandler);

	return app;
};
