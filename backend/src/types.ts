export interface EventSummary {
	id: string;
	name: string;
	venue: string;
	startsAt: string;
}

export type TierCode = 'VIP' | 'FRONT_ROW' | 'GA';

export interface TierAvailability {
	id: string;
	code: TierCode;
	name: string;
	price: number;
	totalQuantity: number;
	availableQuantity: number;
}

export interface EventDetails extends EventSummary {
	tiers: TierAvailability[];
}
