import { pool } from '../db/pool.js';
import { releaseBooking } from './bookingService.js';

export const releaseExpiredBookings = async (batchSize = 100): Promise<number> => {
	const expired = await pool.query<{ id: string }>(
		"SELECT id FROM bookings WHERE status = 'PENDING' AND expires_at < now() ORDER BY expires_at LIMIT $1",
		[batchSize],
	);

	let released = 0;
	for (const { id } of expired.rows) {
		if (await releaseBooking(id, 'EXPIRED', 'Hold expired before payment completed')) {
			released++;
		}
	}
	return released;
};

export const startExpirySweeper = (intervalMs: number): (() => void) => {
	let running = false;

	const timer = setInterval(async () => {
		if (running) return;
		running = true;
		try {
			const released = await releaseExpiredBookings();
			if (released > 0) console.log(`Released ${released} expired booking(s)`);
		} catch (err) {
			console.error('Expiry sweep failed', err);
		} finally {
			running = false;
		}
	}, intervalMs);

	return () => clearInterval(timer);
};
