import { formatPrice } from '../lib/format';
import type { BookingItemInput, PaymentOutcome, TierAvailability } from '../types';

interface Props {
	tiers: TierAvailability[];
	items: BookingItemInput[];
	paymentOutcome: PaymentOutcome | undefined;
	onPaymentOutcomeChange: (outcome: PaymentOutcome | undefined) => void;
	submitting: boolean;
	onBook: () => void;
}

// cents so float dont mess up the total. its just a preview, server total is the real one
const toCents = (amount: number) => Math.round(amount * 100);

export const CartSummary = ({
	tiers,
	items,
	paymentOutcome,
	onPaymentOutcomeChange,
	submitting,
	onBook,
}: Props) => {
	const lines = items.flatMap((item) => {
		const tier = tiers.find((t) => t.code === item.tier);
		if (!tier) return [];
		return [{ ...item, name: tier.name, subtotalCents: toCents(tier.price) * item.quantity }];
	});
	const total = lines.reduce((sum, line) => sum + line.subtotalCents, 0) / 100;
	const empty = lines.length === 0;

	return (
		<aside className="cart-summary" aria-label="Your order">
			<h2>Your order</h2>

			{empty ? (
				<p className="cart-summary__empty">Pick some tickets to continue</p>
			) : (
				<ul className="cart-summary__lines">
					{lines.map((line) => (
						<li key={line.tier}>
							<span>
								{line.quantity} × {line.name}
							</span>
							<span>{formatPrice(line.subtotalCents / 100)}</span>
						</li>
					))}
				</ul>
			)}

			<div className="cart-summary__total">
				<span>Total</span>
				<span>{formatPrice(total)}</span>
			</div>

			<label className="cart-summary__payment">
				<span>Simulated payment</span>
				<select
					value={paymentOutcome ?? ''}
					onChange={(e) =>
						onPaymentOutcomeChange(
							e.target.value === '' ? undefined : (e.target.value as PaymentOutcome),
						)
					}
					disabled={submitting}
				>
					<option value="">Random</option>
					<option value="success">Always succeed</option>
					<option value="fail">Always fail</option>
				</select>
				<small>Payments are simulated, no real charge</small>
			</label>

			<button
				type="button"
				className="button-primary"
				onClick={onBook}
				disabled={empty || submitting}
			>
				{submitting ? 'Booking…' : `Book · ${formatPrice(total)}`}
			</button>
		</aside>
	);
};
