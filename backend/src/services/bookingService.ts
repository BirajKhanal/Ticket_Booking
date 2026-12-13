import { createHash } from 'node:crypto';
import type {
	Booking,
	BookingItemInput,
	CreateBookingInput,
	TierCode,
	BookingStatus,
} from '../types.js';
import type { PoolClient } from 'pg';
import { AppError } from '../lib/errors.js';
import { config } from '../config.js';
import { pool, withTransaction } from '../db/pool.js';
import { chargePayment } from './paymentService.js';

interface BookingRow {
	id: string;
	event_id: string;
	status: BookingStatus;
	total: string;
	failure_reason: string | null;
	expires_at: Date;
	created_at: Date;
}

interface BookingItemRow {
	code: TierCode;
	quantity: number;
	unit_price: string;
}

const toBooking = (row: BookingRow, items: BookingItemRow[]): Booking => ({
	id: row.id,
	eventId: row.event_id,
	status: row.status,
	total: Number(row.total),
	failureReason: row.failure_reason,
	expiresAt: row.expires_at.toISOString(),
	createdAt: row.created_at.toISOString(),
	items: items.map((item) => ({
		tier: item.code,
		quantity: item.quantity,
		unitPrice: Number(item.unit_price),
	})),
});

// sorted so every transaction locks tier rows in the same order to prevent deadlocks
const normalizeItems = (items: BookingItemInput[]): BookingItemInput[] => {
	const tierMap = new Map<TierCode, number>();

	for (const item of items) {
		const currentQty = tierMap.get(item.tier) ?? 0;
		tierMap.set(item.tier, currentQty + item.quantity);
	}

	return Array.from(tierMap, ([tier, quantity]) => ({ tier, quantity })).sort((a, b) =>
		a.tier < b.tier ? -1 : a.tier > b.tier ? 1 : 0,
	);
};

const hashRequest = (eventId: string, items: BookingItemInput[]): string => {
	const jsonString = JSON.stringify({ eventId, items });

	return createHash('sha256').update(jsonString).digest('hex');
};

const notEnoughTickets = async (client: PoolClient, eventId: string, tier: TierCode) => {
	const result = await client.query<{ available_quantity: number }>(
		'SELECT available_quantity FROM ticket_tiers WHERE event_id = $1 AND code = $2',
		[eventId, tier],
	);

	if (result.rows.length === 0) {
		return new AppError(`Unknown tier ${tier}`, 400, 'TIER_NOT_FOUND');
	}

	const left = result.rows[0].available_quantity;
	return new AppError(`Only ${left} ${tier} tickets left`, 409, 'SOLD_OUT');
};

const reserve = async (
	client: PoolClient,
	input: CreateBookingInput,
	items: BookingItemInput[],
	requestHash: string,
): Promise<string | null> => {
	const event = await client.query('SELECT 1 FROM events WHERE id = $1', [input.eventId]);
	if (event.rows.length === 0) {
		throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
	}

	const inserted = await client.query<{ id: string }>(
		`INSERT INTO 
		bookings (event_id, user_id, status, total, idempotency_key, request_hash, expires_at) 
		VALUES ($1, $2, 'PENDING', 0, $3, $4, now() + make_interval(secs => $5)) 
		ON CONFLICT (user_id, idempotency_key) 
		DO NOTHING 
		RETURNING id`,
		[input.eventId, input.userId, input.idempotencyKey, requestHash, config.holdTtlSeconds],
	);

	if (inserted.rows.length === 0) {
		return null;
	}

	const bookingId = inserted.rows[0].id;

	for (const item of items) {
		// check and decrement happens in one statement
		// concurrent booking same tier waits on row lock, then re-checks the where against committed value
		// availability never go below zero
		const tier = await client.query<{ id: string; price: string }>(
			'UPDATE ticket_tiers SET available_quantity = available_quantity - $1 WHERE event_id = $2 AND code = $3 AND available_quantity >= $1 RETURNING id, price',
			[item.quantity, input.eventId, item.tier],
		);

		if (tier.rows.length === 0) {
			throw await notEnoughTickets(client, input.eventId, item.tier);
		}

		const { id: tierId, price } = tier.rows[0];

		await client.query(
			'INSERT INTO booking_items (booking_id, tier_id, quantity, unit_price) VALUES ($1, $2, $3, $4)',
			[bookingId, tierId, item.quantity, price],
		);
	}
	await client.query(
		'UPDATE bookings SET total = (SELECT SUM(quantity * unit_price) FROM booking_items WHERE booking_id = $1) WHERE id = $1',
		[bookingId],
	);

	return bookingId;
};

export const getBooking = async (bookingId: string, userId: string): Promise<Booking> => {
	const booking = await pool.query<BookingRow>(
		'SELECT id, event_id, status, total, failure_reason, expires_at, created_at FROM bookings WHERE id = $1 AND user_id = $2',
		[bookingId, userId],
	);

	if (booking.rows.length === 0) {
		throw new AppError('Booking not found', 404, 'BOOKING_NOT_FOUND');
	}

	const items = await pool.query<BookingItemRow>(
		`SELECT t.code, b.quantity, b.unit_price
		FROM booking_items b
		JOIN ticket_tiers t ON t.id = b.tier_id
		WHERE b.booking_id = $1
		ORDER BY t.code`,
		[bookingId],
	);

	return toBooking(booking.rows[0], items.rows);
};

const findReplayBookingId = async (
	input: CreateBookingInput,
	requestHash: string,
): Promise<string> => {
	const existing = await pool.query<{ id: string; request_hash: string }>(
		'SELECT id, request_hash FROM bookings WHERE user_id = $1 AND idempotency_key = $2',
		[input.userId, input.idempotencyKey],
	);

	// this is using index 0, cause reserve returning null means on conflict found the key
	if (existing.rows[0].request_hash !== requestHash) {
		throw new AppError(
			'Idempotency key was already used for a different request',
			422,
			'IDEMPOTENCY_KEY_REUSED',
		);
	}

	return existing.rows[0].id;
};

const confirmBooking = async (bookingId: string): Promise<boolean> => {
	const result = await pool.query(
		"UPDATE bookings SET status = 'CONFIRMED' WHERE id = $1 AND status = 'PENDING'",
		[bookingId],
	);
	return result.rowCount === 1;
};

export const releaseBooking = async (
	bookingId: string,
	status: 'FAILED' | 'EXPIRED',
	reason: string,
): Promise<boolean> =>
	withTransaction(async (client) => {
		// only the transaction that flips PENDING gets a row back,
		// so stock is restored exactly once
		const updated = await client.query(
			"UPDATE bookings SET status = $2, failure_reason = $3 WHERE id = $1 AND status = 'PENDING' RETURNING id",
			[bookingId, status, reason],
		);

		if (updated.rows.length === 0) {
			return false;
		}

		const items = await client.query<{ tier_id: string; quantity: number; code: TierCode }>(
			`SELECT b.tier_id, b.quantity, t.code
			FROM booking_items b
			JOIN ticket_tiers t ON t.id = b.tier_id
			WHERE b.booking_id = $1`,
			[bookingId],
		);

		// same lock order as reserve
		const sorted = [...items.rows].sort((a, b) =>
			a.code < b.code ? -1 : a.code > b.code ? 1 : 0,
		);

		for (const item of sorted) {
			await client.query(
				'UPDATE ticket_tiers SET available_quantity = available_quantity + $1 WHERE id = $2',
				[item.quantity, item.tier_id],
			);
		}

		return true;
	});

export const createBooking = async (
	input: CreateBookingInput,
): Promise<{ booking: Booking; created: boolean }> => {
	const items = normalizeItems(input.items);
	const requestHash = hashRequest(input.eventId, items);

	const bookingId = await withTransaction((client) => reserve(client, input, items, requestHash));

	if (bookingId === null) {
		const existingId = await findReplayBookingId(input, requestHash);
		return {
			booking: await getBooking(existingId, input.userId),
			created: false,
		};
	}

	const reserved = await getBooking(bookingId, input.userId);
	const payment = await chargePayment(bookingId, reserved.total, input.paymentOutcome);

	if (payment.ok) {
		const confirmed = await confirmBooking(bookingId);
		if (!confirmed) {
			console.warn(`Booking ${bookingId} expired before payment confirmed`);
		}
	} else {
		await releaseBooking(bookingId, 'FAILED', payment.reason ?? 'Payment failed');
	}

	return {
		booking: await getBooking(bookingId, input.userId),
		created: true,
	};
};

export const listBookings = async (userId: string): Promise<Booking[]> => {
	const bookings = await pool.query<BookingRow>(
		`SELECT id, event_id, status, total, failure_reason, expires_at, created_at
		 FROM bookings
		 WHERE user_id = $1
		 ORDER BY created_at DESC
		 LIMIT 50`,
		[userId],
	);

	if (bookings.rows.length === 0) return [];

	const items = await pool.query<BookingItemRow & { booking_id: string }>(
		`SELECT bi.booking_id, t.code, bi.quantity, bi.unit_price
		 FROM booking_items bi
		 JOIN ticket_tiers t ON t.id = bi.tier_id
		 WHERE bi.booking_id = ANY($1)
		 ORDER BY t.code`,
		[bookings.rows.map((b) => b.id)],
	);

	return bookings.rows.map((row) =>
		toBooking(
			row,
			items.rows.filter((item) => item.booking_id === row.id),
		),
	);
};
