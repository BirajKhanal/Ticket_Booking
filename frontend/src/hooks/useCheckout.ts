import { useRef, useState } from 'react';

import { ApiError, createBooking, getBooking } from '../api/client';
import type { Booking, BookingItemInput, PaymentOutcome } from '../types';

type CheckoutState =
	| { status: 'idle' }
	| { status: 'submitting' }
	| { status: 'pending' }
	| { status: 'done'; booking: Booking }
	| { status: 'error'; error: ApiError };

const POLL_MS = 1000;
const MAX_POLLS = 20;

// pending only shows up when a retry hits a booking thats still paying, so just wait it out
const waitForResult = async (booking: Booking) => {
	let current = booking;
	for (let i = 0; i < MAX_POLLS && current.status === 'PENDING'; i++) {
		await new Promise((resolve) => setTimeout(resolve, POLL_MS));
		current = await getBooking(current.id);
	}
	return current;
};

export const useCheckout = (eventId: string) => {
	const [state, setState] = useState<CheckoutState>({ status: 'idle' });
	// one key per checkout attempt. kept on network error so the retry dont book twice,
	// thrown away once server gives a real answer or the cart changes
	const attempt = useRef<{ key: string; cart: string } | null>(null);

	const checkout = async (items: BookingItemInput[], paymentOutcome?: PaymentOutcome) => {
		const cart = JSON.stringify(items);
		if (attempt.current?.cart !== cart) {
			attempt.current = { key: crypto.randomUUID(), cart };
		}

		setState({ status: 'submitting' });
		try {
			let booking = await createBooking(
				{ eventId, items, paymentOutcome },
				attempt.current.key,
			);
			if (booking.status === 'PENDING') {
				setState({ status: 'pending' });
				booking = await waitForResult(booking);
			}
			// still pending after polling, keep the key so booking again just replays it
			if (booking.status !== 'PENDING') attempt.current = null;
			setState({ status: 'done', booking });
			return booking;
		} catch (err) {
			const error =
				err instanceof ApiError ? err : new ApiError('Something went wrong', 0, 'UNKNOWN');
			if (error.code !== 'NETWORK_ERROR') attempt.current = null;
			setState({ status: 'error', error });
			return null;
		}
	};

	const reset = () => setState({ status: 'idle' });

	return { state, checkout, reset };
};
