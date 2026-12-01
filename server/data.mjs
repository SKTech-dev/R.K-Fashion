import 'dotenv/config';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

export const dataDir = path.resolve(process.env.PORTFOLIO_DATA_DIR || '.portfolio-data');
export const mediaDir = path.join(dataDir, 'media');
export const kinds = ['banners', 'collections', 'designs', 'gallery'];
export const seed = JSON.parse(await readFile(new URL('../src/content/seed.json', import.meta.url), 'utf8'));
const schema = await readFile(new URL('schema.sql', import.meta.url), 'utf8');

export async function openDatabase() {
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8, connectionTimeoutMillis: 8000 });
    pool.on('error', (error) => console.error('PostgreSQL connection error:', error.message));
    return {
      query: pool.query.bind(pool),
      close: () => pool.end(),
      async transaction(run) {
        const client = await pool.connect();
        try {
          await client.query('begin');
          const result = await run({ query: client.query.bind(client), exec: client.query.bind(client) });
          await client.query('commit');
          return result;
        } catch (error) {
          await client.query('rollback');
          throw error;
        } finally { client.release(); }
      },
    };
  }
  await mkdir(dataDir, { mode: 0o700, recursive: true });
  return PGlite.create({ dataDir: path.join(dataDir, 'postgres') });
}

export async function initialize(db) {
  return db.transaction(async (tx) => {
    await tx.query('select pg_advisory_xact_lock(587661201)');
    await tx.exec(schema);
    const { rows } = await tx.query("select value from studio.settings where key = 'ip_hash_key'");
    if (rows.length) return rows[0].value;

    const key = randomBytes(32).toString('hex');
    await tx.query("insert into studio.settings (key, value) values ('ip_hash_key', $1)", [key]);
    await tx.query("insert into studio.entries (kind, id, data) values ('brand', 'studio', $1)", [JSON.stringify(seed.brand)]);
    if (process.env.PORTFOLIO_SEED_DEMO !== 'false') {
      for (const kind of kinds) for (const entry of seed[kind]) {
        await tx.query('insert into studio.entries (kind, id, position, data) values ($1, $2, $3, $4)', [kind, entry.id, entry.position, JSON.stringify(entry)]);
      }
    }
    return key;
  });
}

export async function getPortfolio(db) {
  const { rows } = await db.query('select kind, data from studio.entries order by position, id');
  const portfolio = { brand: seed.brand, banners: [], collections: [], designs: [], gallery: [] };
  for (const { kind, data } of rows) {
    if (kind === 'brand') portfolio.brand = data;
    else portfolio[kind].push(data);
  }
  return portfolio;
}

export const lockContent = (db) => db.query('select pg_advisory_xact_lock(587661202)');