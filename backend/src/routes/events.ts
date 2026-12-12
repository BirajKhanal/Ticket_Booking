import { Router, type Request, type Response } from 'express';
import { z } from 'zod';

import { listEvents, getEventWithTiers } from '../services/eventService.js';
import { AppError } from '../lib/errors.js';

const router = Router();

const requestSchema = z.object({
	eventId: z.uuid(),
});

router.get('/', async (_req: Request, res: Response) => {
	const events = await listEvents();

	res.json(events);
});

router.get('/:eventId', async (req: Request, res: Response) => {
	const parsed = requestSchema.safeParse(req.params);

	if (!parsed.success) {
		throw new AppError('Invalid event id', 400, 'INVALID_EVENT_ID');
	}

	const event = await getEventWithTiers(parsed.data.eventId);

	res.json(event);
});

export const eventsRouter = router;
