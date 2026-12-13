import { createHash } from 'node:crypto';
import type { Booking, BookingItemInput, CreateBookingInput, TierCode } from '../types.js';
import type { PoolClient } from 'pg';
import { AppError } from '../lib/errors.js';
import { config } from '../config.js';
import { withTransaction } from '../db/pool.js';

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

export const createBooking = async (input: CreateBookingInput): Promise<string | null> => {
	const items = normalizeItems(input.items);
	const requestHash = hashRequest(input.eventId, items);

	return withTransaction((client) => reserve(client, input, items, requestHash));
};
