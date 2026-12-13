import { config } from '../config.js';
import type { PaymentOutcome, PaymentResult } from '../types.js';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// just to simulate payment
export const chargePayment = async (
	bookingId: string,
	amount: number,
	forceOutcome?: PaymentOutcome,
): Promise<PaymentResult> => {
	await sleep(config.paymentLatencyMs);

	const fails = forceOutcome
		? forceOutcome === 'fail'
		: Math.random() < config.paymentFailureRate;

	return fails ? { ok: false, reason: 'Payment declined' } : { ok: true };
};
