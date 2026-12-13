export interface EventSummary {
	id: string;
	name: string;
	venue: string;
	startsAt: string;
}

export type TierCode = 'VIP' | 'FRONT_ROW' | 'GA';

export interface TierAvailability {
	id: string;
	code: TierCode;
	name: string;
	price: number;
	totalQuantity: number;
	availableQuantity: number;
}

export interface EventDetails extends EventSummary {
	tiers: TierAvailability[];
}

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'FAILED' | 'EXPIRED';

export interface BookingItemInput {
	tier: TierCode;
	quantity: number;
}

export interface CreateBookingInput {
	userId: string;
	idempotencyKey: string;
	eventId: string;
	items: BookingItemInput[];
	paymentOutcome?: PaymentOutcome;
}

export interface Booking {
	id: string;
	eventId: string;
	status: BookingStatus;
	total: number;
	failureReason: string | null;
	expiresAt: string;
	createdAt: string;
	items: {
		tier: TierCode;
		quantity: number;
		unitPrice: number;
	}[];
}

export type PaymentOutcome = 'success' | 'fail';

export interface PaymentResult {
	ok: boolean;
	reason?: string;
}
