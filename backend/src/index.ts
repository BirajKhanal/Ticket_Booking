import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { startExpirySweeper } from './services/expirySweeper.js';

const app = createApp();

const server = app.listen(config.port, (error) => {
	if (error) {
		console.error(error);
		process.exit(1);
	}
	console.log(`API listening on http://localhost:${config.port}`);
});

const stopSweeper = startExpirySweeper(config.sweepIntervalMs);

function shutdown(signal: NodeJS.Signals) {
	console.log(`${signal} received, shutting down`);

	// Force exit if in-flight requests don't finish in time.
	setTimeout(() => process.exit(1), 10_000).unref();

	stopSweeper();

	server.close(async () => {
		await pool.end();
		process.exit(0);
	});
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
