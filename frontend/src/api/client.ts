import { getUserId } from '../lib/user';
import type {
	ApiErrorBody,
	Booking,
	BookingItemInput,
	EventDetails,
	PaymentOutcome,
} from '../types';

export class ApiError extends Error {
	readonly status: number;
	readonly code: string;

	constructor(message: string, status: number, code: string) {
		super(message);
		this.name = 'ApiError';
		this.status = status;
		this.code = code;
	}
}

const request = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
	let res: Response;
	try {
		res = await fetch(`/api${path}`, {
			...init,
			headers: {
				'Content-Type': 'application/json',
				'X-User-Id': getUserId(),
				...init.headers,
			},
		});
	} catch (err) {
		if (init.signal?.aborted) {
			throw err;
		}
		throw new ApiError('Network error, please check you connection', 0, 'NETWORK_ERROR');
	}

	const body = await res.json().catch(() => null);

	if (!res.ok) {
		const error = (body as ApiErrorBody | null)?.error;
		throw new ApiError(
			error?.message ?? 'Something went wrong',
			res.status,
			error?.code ?? 'UNKNOWN',
		);
	}

	return body as T;
};

export const getEvent = (eventId: string, signal?: AbortSignal) =>
	request<EventDetails>(`/events/${eventId}`, { signal });

export const createBooking = (
	input: { eventId: string; items: BookingItemInput[]; paymentOutcome?: PaymentOutcome },
	idempotencyKey: string,
) =>
	request<Booking>('/bookings', {
		method: 'POST',
		headers: { 'Idempotency-Key': idempotencyKey },
		body: JSON.stringify(input),
	});

export const getBooking = (bookingId: string) => request<Booking>(`/bookings/${bookingId}`);

export const listBookings = () => request<Booking[]>('/bookings');
