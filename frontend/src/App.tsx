import { useEffect, useRef, useState } from 'react';

import { CartSummary } from './components/CartSummary';
import { MyBookings } from './components/MyBookings';
import { TierCard } from './components/TierCard';
import { useBookings } from './hooks/useBookings';
import { useCheckout } from './hooks/useCheckout';
import { useEvent } from './hooks/useEvent';
import { maxSelectable } from './lib/cart';
import { friendlyError } from './lib/errors';
import { formatDateTime, formatPrice } from './lib/format';
import { getUserId } from './lib/user';
import type { PaymentOutcome, TierCode } from './types';

const EVENT_ID = '00000000-0000-4000-8000-000000000001';

const EMPTY_CART: Record<TierCode, number> = { VIP: 0, FRONT_ROW: 0, GA: 0 };

function App() {
	const { event, error, loading, refresh } = useEvent(EVENT_ID);
	const { state, checkout, reset } = useCheckout(EVENT_ID);
	const { bookings, error: bookingsError, refresh: refreshBookings } = useBookings();
	const [cart, setCart] = useState(EMPTY_CART);
	const [paymentOutcome, setPaymentOutcome] = useState<PaymentOutcome | undefined>();
	const resultRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (state.status === 'done' || state.status === 'error' || state.status === 'pending') {
			const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
			resultRef.current?.scrollIntoView({
				behavior: reduceMotion ? 'auto' : 'smooth',
				block: 'nearest',
			});
		}
	}, [state.status]);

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

	// same array goes to the summary and the request, so what you see is what gets booked
	const items = event.tiers
		.map((tier) => ({
			tier: tier.code,
			quantity: Math.min(cart[tier.code], maxSelectable(tier)),
		}))
		.filter((item) => item.quantity > 0);

	const handleQuantityChange = (code: TierCode, quantity: number) => {
		setCart((current) => ({ ...current, [code]: quantity }));
		if (state.status === 'done' || state.status === 'error') reset();
	};

	const handleBook = async () => {
		const booking = await checkout(items, paymentOutcome);
		if (booking?.status === 'CONFIRMED') setCart(EMPTY_CART);
		refresh();
		refreshBookings();
	};

	return (
		<main className="page">
			<header className="event-header">
				<p className="event-header__user">Signed in as {getUserId()} (mock user)</p>
				<h1>{event.name}</h1>
				<p className="event-header__meta">
					{event.venue} · Starts{' '}
					<time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
				</p>
			</header>

			{error && (
				<div className="banner banner--warning" role="status">
					Couldn't refresh availability, showing the last known numbers.
				</div>
			)}

			{state.status !== 'idle' && state.status !== 'submitting' && (
				<div ref={resultRef} className="checkout-result">
					{state.status === 'done' && state.booking.status === 'CONFIRMED' && (
						<div className="banner banner--success" role="status">
							Booked! {formatPrice(state.booking.total)} paid. Booking id{' '}
							{state.booking.id.slice(0, 8)}
						</div>
					)}
					{state.status === 'done' && state.booking.status === 'FAILED' && (
						<div className="banner banner--error" role="alert">
							{state.booking.failureReason ?? 'Payment failed'}. Your tickets were
							released, try again.
						</div>
					)}
					{state.status === 'done' && state.booking.status === 'EXPIRED' && (
						<div className="banner banner--error" role="alert">
							Your hold expired before payment went through, tickets were released.
							Try again.
						</div>
					)}
					{state.status === 'done' && state.booking.status === 'PENDING' && (
						<div className="banner banner--warning" role="status">
							Taking longer than usual. Hit book again to check, you wont be charged
							twice
						</div>
					)}
					{state.status === 'pending' && (
						<div className="banner banner--warning" role="status">
							Finishing your booking…
						</div>
					)}
					{state.status === 'error' && (
						<div className="banner banner--error" role="alert">
							{friendlyError(state.error)}
						</div>
					)}
				</div>
			)}

			<div className="checkout-layout">
				<section className="tier-grid" aria-label="Ticket tiers">
					{event.tiers.map((tier) => (
						<TierCard
							key={tier.id}
							tier={tier}
							// someone else might of bought some meanwhile, never show more than whats left
							quantity={Math.min(cart[tier.code], maxSelectable(tier))}
							onChange={(quantity) => handleQuantityChange(tier.code, quantity)}
						/>
					))}
				</section>

				<CartSummary
					tiers={event.tiers}
					items={items}
					paymentOutcome={paymentOutcome}
					onPaymentOutcomeChange={setPaymentOutcome}
					submitting={state.status === 'submitting' || state.status === 'pending'}
					onBook={handleBook}
				/>
			</div>

			<MyBookings bookings={bookings} tiers={event.tiers} error={bookingsError} />
		</main>
	);
}

export default App;
