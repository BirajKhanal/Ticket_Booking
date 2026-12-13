import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
	PORT: z.coerce.number().int().positive().default(4000),
	DATABASE_URL: z.url(),
	HOLD_TTL_SECONDS: z.coerce.number().int().positive().default(300),
	PAYMENT_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0.1),
	PAYMENT_LATENCY_MS: z.coerce.number().int().min(0).default(150),
	SWEEP_INTERVAL_MS: z.coerce.number().int().positive().default(30000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
	console.error(`Invalid environment variables:\n${z.prettifyError(parsed.error)}`);
	process.exit(1);
}

export const config = {
	port: parsed.data.PORT,
	databaseUrl: parsed.data.DATABASE_URL,
	holdTtlSeconds: parsed.data.HOLD_TTL_SECONDS,
	paymentFailureRate: parsed.data.PAYMENT_FAILURE_RATE,
	paymentLatencyMs: parsed.data.PAYMENT_LATENCY_MS,
	sweepIntervalMs: parsed.data.SWEEP_INTERVAL_MS,
} as const;
