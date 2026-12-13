import type { TierAvailability } from '../types';

// Matches the backend's per-tier limit on a single booking.
export const MAX_PER_TIER = 10;

export const maxSelectable = (tier: TierAvailability) =>
	Math.min(MAX_PER_TIER, tier.availableQuantity);
