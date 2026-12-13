import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
	PORT: z.coerce.number().int().positive().default(4000),
	DATABASE_URL: z.url(),
	HOLD_TTL_SECONDS: z.coerce.number().int().positive().default(300),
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
} as const;
