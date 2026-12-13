import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireUser } from '../middleware/user.js';
import { AppError } from '../lib/errors.js';
import { createBooking, getBooking, listBookings } from '../services/bookingService.js';

const createBookingSchema = z.object({
	eventId: z.uuid(),
	items: z
		.array(
			z.object({
				tier: z.enum(['VIP', 'FRONT_ROW', 'GA']),
				quantity: z.number().int().min(1).max(10),
			}),
		)
		.min(1)
		.max(3),
	paymentOutcome: z.enum(['success', 'fail']).optional(),
});

const idempotencyKeySchema = z.string().trim().min(1).max(100);
const bookingIdSchema = z.object({ bookingId: z.uuid() });

const router = Router();

router.use(requireUser);

router.post('/', async (req: Request, res: Response) => {
	const idempotencyKey = idempotencyKeySchema.safeParse(req.header('Idempotency-Key'));
	if (!idempotencyKey.success) {
		throw new AppError(
			'Missing or invalid Idempotency-Key header',
			400,
			'MISSING_IDEMPOTENCY_KEY',
		);
	}

	const body = createBookingSchema.safeParse(req.body);
	if (!body.success) {
		throw new AppError(z.prettifyError(body.error), 400, 'INVALID_INPUT');
	}

	const { booking, created } = await createBooking({
		...body.data,
		userId: res.locals.userId,
		idempotencyKey: idempotencyKey.data,
	});

	res.status(created ? 201 : 200).json(booking);
});

router.get('/', async (_req: Request, res: Response) => {
	res.json(await listBookings(res.locals.userId));
});

router.get('/:bookingId', async (req: Request, res: Response) => {
	const params = bookingIdSchema.safeParse(req.params);
	if (!params.success) {
		throw new AppError('Invalid booking id', 400, 'INVALID_BOOKING_ID');
	}
	res.json(await getBooking(params.data.bookingId, res.locals.userId));
});

export const bookingsRouter = router;
