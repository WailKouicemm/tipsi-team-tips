import { randomUUID } from 'node:crypto';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { startDatabase } from '../helpers';

const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';
const CHECK_VIOLATION = '23514';

describe('schema: tips, events and webhook dedup', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let restaurantId: string;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
    await runMigrations(pool);
    restaurantId = await insertRestaurant();
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  async function insertRestaurant(): Promise<string> {
    const id = randomUUID();
    await pool.query('INSERT INTO restaurants (id, slug, name) VALUES ($1, $2, $3)', [
      id,
      `r-${id}`,
      'Resto',
    ]);
    return id;
  }

  async function insertTip(
    fields: { amountCents?: number; status?: string; key?: string; restaurant?: string } = {},
  ): Promise<string> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO tips (id, restaurant_id, amount_cents, status, idempotency_key, request_hash, business_date)
       VALUES ($1, $2, $3, $4, $5, 'hash', '2026-12-20')`,
      [
        id,
        fields.restaurant ?? restaurantId,
        fields.amountCents ?? 500,
        fields.status ?? 'pending',
        fields.key ?? randomUUID(),
      ],
    );
    return id;
  }

  it('a tip is pending, in EUR, by default', async () => {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO tips (id, restaurant_id, amount_cents, idempotency_key, request_hash, business_date)
       VALUES ($1, $2, 500, $3, 'hash', '2026-12-20')`,
      [id, restaurantId, randomUUID()],
    );

    const { rows } = await pool.query('SELECT status, currency FROM tips WHERE id = $1', [id]);
    expect(rows[0]).toEqual({ status: 'pending', currency: 'EUR' });
  });

  it('the amount stays between 1 € and 200 €, in cents', async () => {
    await insertTip({ amountCents: 100 });
    await insertTip({ amountCents: 20000 });
    await expect(insertTip({ amountCents: 99 })).rejects.toMatchObject({ code: CHECK_VIOLATION });
    await expect(insertTip({ amountCents: 20001 })).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('the status is only pending, succeeded or failed', async () => {
    await insertTip({ status: 'succeeded' });
    await insertTip({ status: 'failed' });
    await expect(insertTip({ status: 'refunded' })).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('an idempotency key is unique per restaurant', async () => {
    await insertTip({ key: 'key-1' });

    await expect(insertTip({ key: 'key-1' })).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
    await insertTip({ key: 'key-1', restaurant: await insertRestaurant() });
  });

  it('a provider payment id belongs to one tip only', async () => {
    const setPaymentId = (tipId: string) =>
      pool.query("UPDATE tips SET provider_payment_id = 'pay_1' WHERE id = $1", [tipId]);

    await setPaymentId(await insertTip());
    await expect(setPaymentId(await insertTip())).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });

  it('a timeline event belongs to an existing tip, in insertion order', async () => {
    const tipId = await insertTip();
    const addEvent = (tip: string, type: string) =>
      pool.query('INSERT INTO tip_events (tip_id, type) VALUES ($1, $2)', [tip, type]);

    await addEvent(tipId, 'created');
    await addEvent(tipId, 'provider_requested');
    const { rows } = await pool.query('SELECT type FROM tip_events WHERE tip_id = $1 ORDER BY id', [tipId]);
    expect(rows.map((row) => row.type)).toEqual(['created', 'provider_requested']);
    await expect(addEvent(randomUUID(), 'created')).rejects.toMatchObject({ code: FOREIGN_KEY_VIOLATION });
  });

  it('a webhook event id is recorded only once', async () => {
    const recordWebhook = () =>
      pool.query("INSERT INTO webhook_events (event_id, type) VALUES ('evt_1', 'payment.succeeded')");

    await recordWebhook();
    await expect(recordWebhook()).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });
});
