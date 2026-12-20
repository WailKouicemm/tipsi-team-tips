import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/shared/database/migrate';
import { startDatabase } from '../helpers';

async function migrationsFolder(files: Record<string, string>): Promise<string> {
  const folder = await mkdtemp(path.join(tmpdir(), 'migrations-'));
  for (const [name, sql] of Object.entries(files)) await writeFile(path.join(folder, name), sql);
  return folder;
}

describe('runMigrations', () => {
  let container: StartedPostgreSqlContainer;
  let pool: Pool;

  beforeAll(async () => {
    ({ container, pool } = await startDatabase());
  });

  beforeEach(async () => {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  });

  afterAll(async () => {
    await pool.end();
    await container.stop();
  });

  it('applies the .sql files in name order and returns their names', async () => {
    const folder = await migrationsFolder({
      '002_insert.sql': "INSERT INTO notes (text) VALUES ('hello')",
      '001_create.sql': 'CREATE TABLE notes (text TEXT NOT NULL)',
      'README.txt': 'not a migration',
    });

    expect(await runMigrations(pool, folder)).toEqual(['001_create.sql', '002_insert.sql']);
    const { rows } = await pool.query('SELECT text FROM notes');
    expect(rows).toEqual([{ text: 'hello' }]);
  });

  it('records applied files and never runs them twice', async () => {
    const folder = await migrationsFolder({
      '001_create.sql': 'CREATE TABLE notes (text TEXT NOT NULL)',
      '002_insert.sql': "INSERT INTO notes (text) VALUES ('hello')",
    });

    await runMigrations(pool, folder);
    expect(await runMigrations(pool, folder)).toEqual([]);

    const { rows } = await pool.query('SELECT count(*)::int AS count FROM notes');
    expect(rows[0].count).toBe(1);
    const recorded = await pool.query('SELECT name FROM schema_migrations ORDER BY name');
    expect(recorded.rows.map((row) => row.name)).toEqual(['001_create.sql', '002_insert.sql']);
  });

  it('a failing file is rolled back and not recorded, the previous ones stay', async () => {
    const folder = await migrationsFolder({
      '001_create.sql': 'CREATE TABLE notes (text TEXT NOT NULL)',
      '002_broken.sql': "CREATE TABLE half_done (id INT); INSERT INTO missing_table VALUES ('x')",
    });

    await expect(runMigrations(pool, folder)).rejects.toThrow(/missing_table/);

    const tables = await pool.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1");
    expect(tables.rows.map((row) => row.tablename)).toEqual(['notes', 'schema_migrations']);
    const recorded = await pool.query('SELECT name FROM schema_migrations');
    expect(recorded.rows.map((row) => row.name)).toEqual(['001_create.sql']);
  });

  it('two instances starting together apply each file only once, without error', async () => {
    const folder = await migrationsFolder({
      '001_create.sql': 'CREATE TABLE notes (text TEXT NOT NULL)',
      '002_insert.sql': "INSERT INTO notes (text) VALUES ('hello')",
    });

    const results = await Promise.all([runMigrations(pool, folder), runMigrations(pool, folder)]);

    expect(results.flat().sort()).toEqual(['001_create.sql', '002_insert.sql']);
    const { rows } = await pool.query('SELECT count(*)::int AS count FROM notes');
    expect(rows[0].count).toBe(1);
  });
});
