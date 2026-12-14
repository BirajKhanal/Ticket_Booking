import { useCallback, useEffect, useState } from 'react';

import { ApiError, getEvent } from '../api/client';
import type { EventDetails } from '../types';

const REFRESH_MS = 5_000;

export const useEvent = (eventId: string) => {
	const [event, setEvent] = useState<EventDetails | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [reloadKey, setReloadKey] = useState(0);

	useEffect(() => {
		const controller = new AbortController();

		const load = () =>
			getEvent(eventId, controller.signal)
				.then((data) => {
					setEvent(data);
					setError(null);
				})
				.catch((err) => {
					if (controller.signal.aborted) return;
					setError(err instanceof ApiError ? err.message : 'Could not load event');
				});

		load();
		const timer = setInterval(load, REFRESH_MS);
		return () => {
			controller.abort();
			clearInterval(timer);
		};
	}, [eventId, reloadKey]);

	const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

	return { event, error, loading: !event && !error, refresh };
};
