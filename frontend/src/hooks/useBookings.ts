import { useCallback, useEffect, useState } from 'react';

import { ApiError, listBookings } from '../api/client';
import type { Booking } from '../types';

export const useBookings = () => {
	const [bookings, setBookings] = useState<Booking[]>([]);
	const [error, setError] = useState<string | null>(null);
	const [reloadKey, setReloadKey] = useState(0);

	useEffect(() => {
		// so a slow old response cant overwrite a newer one
		let cancelled = false;

		listBookings()
			.then((data) => {
				if (cancelled) return;
				setBookings(data);
				setError(null);
			})
			.catch((err) => {
				if (cancelled) return;
				setError(err instanceof ApiError ? err.message : 'Could not load bookings');
			});

		return () => {
			cancelled = true;
		};
	}, [reloadKey]);

	const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

	return { bookings, error, refresh };
};
