import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Pool } from 'pg';

const MIGRATIONS_FOLDER = path.join(__dirname, '../../../migrations');
const MIGRATIONS_LOCK_ID = 42;

export async function runMigrations(pool: Pool, folder = MIGRATIONS_FOLDER): Promise<string[]> {
  const client = await pool.connect();
  await client.query('SELECT pg_advisory_lock($1)', [MIGRATIONS_LOCK_ID]);
  try {
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())',
    );
    const done = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const alreadyApplied = new Set(done.rows.map((row) => row.name));
    const files = (await readdir(folder)).filter((file) => file.endsWith('.sql')).sort();

    const applied: string[] = [];
    for (const file of files) {
      if (alreadyApplied.has(file)) continue;
      await client.query('BEGIN');
      try {
        await client.query(await readFile(path.join(folder, file), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
      applied.push(file);
    }
    return applied;
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATIONS_LOCK_ID]);
    client.release();
  }
}
