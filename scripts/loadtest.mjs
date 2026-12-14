// quick load test for the p95 < 500ms claim, plus checks nothing got oversold
// usage: node scripts/loadtest.mjs   (api must be running, books real tickets so db:reset after)
const API = process.env.API_URL ?? 'http://localhost:4000/api';
const EVENT_ID = '00000000-0000-4000-8000-000000000001';
const BOOKINGS = Number(process.env.BOOKINGS ?? 200);
const READS = Number(process.env.READS ?? 2000);
const READ_CONCURRENCY = Number(process.env.READ_CONCURRENCY ?? 100);

const timed = async (fn) => {
	const started = performance.now();
	const result = await fn();
	return { ...result, ms: performance.now() - started };
};

const percentiles = (results) => {
	const ms = results.map((r) => r.ms).sort((a, b) => a - b);
	const at = (p) => ms[Math.min(ms.length - 1, Math.floor((p / 100) * ms.length))].toFixed(0);
	return `p50=${at(50)}ms p95=${at(95)}ms p99=${at(99)}ms max=${ms.at(-1).toFixed(0)}ms`;
};

const p95 = (results) => {
	const ms = results.map((r) => r.ms).sort((a, b) => a - b);
	return ms[Math.min(ms.length - 1, Math.floor(0.95 * ms.length))];
};

const vipLeft = async () => {
	const event = await (await fetch(`${API}/events/${EVENT_ID}`)).json();
	return event.tiers.find((t) => t.code === 'VIP').availableQuantity;
};

const book = (i) =>
	timed(async () => {
		const res = await fetch(`${API}/bookings`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'X-User-Id': `load-${i}`,
				'Idempotency-Key': crypto.randomUUID(),
			},
			body: JSON.stringify({ eventId: EVENT_ID, items: [{ tier: 'VIP', quantity: 1 }] }),
		});
		const body = await res.json();
		return { status: res.status, bookingStatus: body.status, code: body.error?.code };
	});

const read = () =>
	timed(async () => {
		const res = await fetch(`${API}/events/${EVENT_ID}`);
		await res.arrayBuffer();
		return { status: res.status };
	});

// keeps READ_CONCURRENCY requests in flight till READS are done
const readLoad = async () => {
	const results = [];
	let next = 0;
	const worker = async () => {
		while (next < READS) {
			next++;
			results.push(await read());
		}
	};
	await Promise.all(Array.from({ length: READ_CONCURRENCY }, worker));
	return results;
};

const startLeft = await vipLeft();
if (startLeft === 0) {
	console.log('VIP is already sold out, run yarn db:reset && yarn db:setup first');
	process.exit(1);
}

console.log(`\n${BOOKINGS} concurrent bookings for ${startLeft} VIP tickets`);
const bookings = await Promise.all(Array.from({ length: BOOKINGS }, (_, i) => book(i)));
const count = (fn) => bookings.filter(fn).length;
const confirmed = count((r) => r.bookingStatus === 'CONFIRMED');
const failed = count((r) => r.bookingStatus === 'FAILED');
const soldOut = count((r) => r.code === 'SOLD_OUT');
const errors = count((r) => r.status >= 500 || (r.status >= 400 && r.code !== 'SOLD_OUT'));
const endLeft = await vipLeft();

console.log(`  confirmed=${confirmed} failed=${failed} sold_out=${soldOut} errors=${errors}`);
console.log(`  confirmed + left = ${confirmed + endLeft} (should be ${startLeft})`);
console.log(`  ${percentiles(bookings)}`);

console.log(`\n${READS} event reads, ${READ_CONCURRENCY} at a time`);
const reads = await readLoad();
console.log(`  errors=${reads.filter((r) => r.status !== 200).length}`);
console.log(`  ${percentiles(reads)}`);

const ok =
	confirmed + endLeft === startLeft && errors === 0 && p95(bookings) < 500 && p95(reads) < 500;
console.log(ok ? '\nPASS: no oversell, p95 under 500ms' : '\nFAIL');
process.exit(ok ? 0 : 1);
