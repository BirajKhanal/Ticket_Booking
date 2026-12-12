import type { QueryResult } from 'pg';

import type { EventDetails, EventSummary, TierAvailability, TierCode } from '../types.js';

import { pool } from '../db/pool.js';
import { AppError } from '../lib/errors.js';

interface EventRow {
	id: string;
	name: string;
	venue: string;
	starts_at: Date;
}

interface TierRow {
	id: string;
	code: TierCode;
	name: string;
	price: string;
	total_quantity: number;
	available_quantity: number;
}

const toEventSummary = (event: EventRow): EventSummary => {
	return {
		id: event.id,
		name: event.name,
		venue: event.venue,
		startsAt: event.starts_at.toISOString(),
	};
};

const toTier = (tier: TierRow): TierAvailability => {
	return {
		id: tier.id,
		name: tier.name,
		code: tier.code,
		price: Number(tier.price),
		totalQuantity: tier.total_quantity,
		availableQuantity: tier.available_quantity,
	};
};

export const listEvents = async (): Promise<EventSummary[]> => {
	const eventsResult = await pool.query<EventRow>(
		'SELECT id, name, venue, starts_at FROM events ORDER BY starts_at',
	);

	return eventsResult.rows.map(toEventSummary);
};

export const getEventWithTiers = async (eventId: string): Promise<EventDetails> => {
	const eventResult = await pool.query<EventRow>(
		'SELECT id, name, venue, starts_at FROM events WHERE id = $1',
		[eventId],
	);

	if (eventResult.rows.length === 0) {
		throw new AppError('Event not found', 404, 'EVENT_NOT_FOUND');
	}

	const tiersResult = await pool.query<TierRow>(
		'SELECT id, code, name, price, total_quantity, available_quantity FROM ticket_tiers WHERE event_id = $1 ORDER BY price DESC',
		[eventId],
	);

	const event = toEventSummary(eventResult.rows[0]);

	return {
		...event,
		tiers: tiersResult.rows.map(toTier),
	};
};
