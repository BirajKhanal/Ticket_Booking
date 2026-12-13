import { useState } from 'react';

import { TierCard } from './components/TierCard';
import { useEvent } from './hooks/useEvent';
import { maxSelectable } from './lib/cart';
import { formatDateTime } from './lib/format';
import { getUserId } from './lib/user';
import type { TierCode } from './types';

const EVENT_ID = '00000000-0000-4000-8000-000000000001';

const EMPTY_CART: Record<TierCode, number> = { VIP: 0, FRONT_ROW: 0, GA: 0 };

function App() {
	const { event, error, loading, refresh } = useEvent(EVENT_ID);
	const [cart, setCart] = useState(EMPTY_CART);

	if (loading) {
		return (
			<main className="page">
				<p className="status">Loading tickets…</p>
			</main>
		);
	}

	if (!event) {
		return (
			<main className="page">
				<div className="banner banner--error" role="alert">
					<p>{error}</p>
					<button type="button" onClick={() => refresh()}>
						Try again
					</button>
				</div>
			</main>
		);
	}

	return (
		<main className="page">
			<header className="event-header">
				<p className="event-header__user">Signed in as {getUserId()} (mock user)</p>
				<h1>{event.name}</h1>
				<p className="event-header__meta">
					{event.venue} ·{' '}
					<time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
				</p>
			</header>

			{error && (
				<div className="banner banner--warning" role="status">
					Couldn't refresh availability, showing the last known numbers.
				</div>
			)}

			<section className="tier-grid" aria-label="Ticket tiers">
				{event.tiers.map((tier) => (
					<TierCard
						key={tier.id}
						tier={tier}
						// If someone else bought tickets meanwhile, never show more than is left.
						quantity={Math.min(cart[tier.code], maxSelectable(tier))}
						onChange={(quantity) =>
							setCart((current) => ({ ...current, [tier.code]: quantity }))
						}
					/>
				))}
			</section>
		</main>
	);
}

export default App;
