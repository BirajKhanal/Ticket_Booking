import { formatDateTime, formatPrice } from '../lib/format';
import type { Booking, TierAvailability, TierCode } from '../types';

interface Props {
	bookings: Booking[];
	tiers: TierAvailability[];
	error: string | null;
}

export const MyBookings = ({ bookings, tiers, error }: Props) => {
	const tierName = (code: TierCode) => tiers.find((t) => t.code === code)?.name ?? code;

	return (
		<section className="my-bookings" aria-label="My bookings">
			<h2>My bookings</h2>

			{error && <p className="my-bookings__empty">{error}</p>}
			{!error && bookings.length === 0 && (
				<p className="my-bookings__empty">No bookings yet</p>
			)}

			{bookings.length > 0 && (
				<ul className="my-bookings__list">
					{bookings.map((booking) => (
						<li key={booking.id} className="booking-row">
							<span className={`badge badge--${booking.status.toLowerCase()}`}>
								{booking.status}
							</span>
							<div className="booking-row__details">
								<span>
									{booking.items
										.map((item) => `${item.quantity} × ${tierName(item.tier)}`)
										.join(', ')}
								</span>
								<small>
									<time dateTime={booking.createdAt}>
										{formatDateTime(booking.createdAt)}
									</time>
									{booking.failureReason && ` · ${booking.failureReason}`}
								</small>
							</div>
							<span className="booking-row__total">{formatPrice(booking.total)}</span>
						</li>
					))}
				</ul>
			)}
		</section>
	);
};
