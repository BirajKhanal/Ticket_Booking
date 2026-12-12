import { pathToFileURL } from 'node:url';
import { pool, withTransaction } from './pool.js';

// Fixed id so re-running the seed updates nothing and creates no duplicates.
export const SEED_EVENT_ID = '00000000-0000-4000-8000-000000000001';

const EVENT = {
  id: SEED_EVENT_ID,
  name: 'Summer Night Live',
  venue: 'Riverside Arena',
  startsAt: '2027-07-17T19:00:00Z',
};

const TIERS = [
  { code: 'VIP', name: 'VIP', price: 100, quantity: 50 },
  { code: 'FRONT_ROW', name: 'Front Row', price: 50, quantity: 100 },
  { code: 'GA', name: 'General Admission', price: 10, quantity: 500 },
] as const;

export async function seed(): Promise<void> {
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO events (id, name, venue, starts_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [EVENT.id, EVENT.name, EVENT.venue, EVENT.startsAt],
    );

    for (const tier of TIERS) {
      await client.query(
        `INSERT INTO ticket_tiers (event_id, code, name, price, total_quantity, available_quantity)
         VALUES ($1, $2, $3, $4, $5, $5)
         ON CONFLICT (event_id, code) DO NOTHING`,
        [EVENT.id, tier.code, tier.name, tier.price, tier.quantity],
      );
    }
  });

  console.log(`Seeded event "${EVENT.name}" with ${TIERS.length} tiers`);
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) {
  seed()
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
