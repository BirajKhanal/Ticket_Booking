const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatPrice = (amount: number) => usd.format(amount);

// Shown in the visitor's own timezone
// with this there is not ambiguity
export const formatDateTime = (iso: string) =>
	new Intl.DateTimeFormat(undefined, {
		dateStyle: 'full',
		timeStyle: 'short',
		timeZoneName: 'short',
	}).format(new Date(iso));
