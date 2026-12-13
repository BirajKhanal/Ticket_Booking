import { useRef, useState } from 'react';

import { ApiError, createBooking } from '../api/client';
import type { Booking, BookingItemInput, PaymentOutcome } from '../types';

type CheckoutState =
	| { status: 'idle' }
	| { status: 'submitting' }
	| { status: 'done'; booking: Booking }
	| { status: 'error'; error: ApiError };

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
			const booking = await createBooking(
				{ eventId, items, paymentOutcome },
				attempt.current.key,
			);
			attempt.current = null;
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
