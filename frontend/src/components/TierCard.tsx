import { maxSelectable } from '../lib/cart';
import { formatPrice } from '../lib/format';
import type { TierAvailability } from '../types';
import { QuantityStepper } from './QuantityStepper';

const LOW_STOCK = 10;

interface Props {
	tier: TierAvailability;
	quantity: number;
	onChange: (quantity: number) => void;
}

const availabilityLabel = (available: number) => {
	if (available === 0) return 'Sold out';
	if (available <= LOW_STOCK) return `Only ${available} left`;
	return `${available} available`;
};

export const TierCard = ({ tier, quantity, onChange }: Props) => {
	const soldOut = tier.availableQuantity === 0;
	const lowStock = !soldOut && tier.availableQuantity <= LOW_STOCK;

	return (
		<article className={`tier-card${soldOut ? ' tier-card--sold-out' : ''}`}>
			<div className="tier-card__header">
				<h2 className="tier-card__name">{tier.name}</h2>
				<p className="tier-card__price">{formatPrice(tier.price)}</p>
			</div>

			<p
				className={`tier-card__availability${lowStock ? ' tier-card__availability--low' : ''}`}
			>
				{availabilityLabel(tier.availableQuantity)}
			</p>

			<QuantityStepper
				value={quantity}
				max={maxSelectable(tier)}
				onChange={onChange}
				label={tier.name}
			/>
		</article>
	);
};
