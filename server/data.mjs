import 'dotenv/config';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import { cloudinaryEnabled } from './cloudinary.mjs';

export const dataDir = path.resolve(process.env.PORTFOLIO_DATA_DIR || '.portfolio-data');
export const mediaDir = path.join(dataDir, 'media');
export const kinds = ['banners', 'collections', 'designs', 'gallery'];
export const seed = JSON.parse(await readFile(new URL('../src/content/seed.json', import.meta.url), 'utf8'));
const seedMedia = JSON.parse(await readFile(new URL('cloudinary-seed-media.json', import.meta.url), 'utf8'));
const schema = await readFile(new URL('schema.sql', import.meta.url), 'utf8');

const localToCloud = new Map(seedMedia.map((item) => [`/images/${item.file}`, item.url]));

async function registerSeedMedia(tx) {
  if (!cloudinaryEnabled) return;
  for (const item of seedMedia) {
    await tx.query(
      'insert into studio.media (id, object_key, name, url, storage, width, height, bytes) values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing',
      [randomUUID(), item.objectKey, item.name, item.url, 'cloudinary', item.width, item.height, item.bytes],
    );
  }
}

function migrateEntryImages(data) {
  let changed = false;
  const next = { ...data };
  for (const field of ['storyImage', 'image']) {
    if (typeof next[field] === 'string' && localToCloud.has(next[field])) {
      next[field] = localToCloud.get(next[field]);
      changed = true;
    }
  }
  if (Array.isArray(next.images)) {
    next.images = next.images.map((photo) => {
      if (photo && typeof photo.url === 'string' && localToCloud.has(photo.url)) {
        changed = true;
        return { ...photo, url: localToCloud.get(photo.url) };
      }
      return photo;
    });
  }
  return changed ? next : null;
}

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
    if (rows.length) {
      const { rows: [brandRow] } = await tx.query("select data from studio.entries where kind = 'brand' and id = 'studio'");
      if (brandRow?.data?.name === 'FORMA') {
        const brand = {
          ...brandRow.data,
          name: 'R.K Fashion',
          storyIntro: brandRow.data.storyIntro?.replace(/^FORMA /, 'R.K Fashion ') ?? brandRow.data.storyIntro,
          history: brandRow.data.history?.replace(/^FORMA /, 'R.K Fashion ') ?? brandRow.data.history,
          facebook: !brandRow.data.facebook || brandRow.data.facebook === 'https://www.facebook.com/'
            ? 'https://www.facebook.com/profile.php?id=100094462506282' : brandRow.data.facebook,
          instagram: brandRow.data.instagram === 'https://www.instagram.com/' ? '' : brandRow.data.instagram,
        };
        await tx.query("update studio.entries set data = $1, updated_at = now() where kind = 'brand' and id = 'studio'", [JSON.stringify(brand)]);
      }
      const { rows: [galleryRow] } = await tx.query("select data from studio.entries where kind = 'gallery' and id = 'hard-light'");
      if (galleryRow?.data?.alt?.startsWith('FORMA ')) {
        const updated = { ...galleryRow.data, alt: galleryRow.data.alt.replace(/^FORMA /, 'R.K Fashion ') };
        await tx.query("update studio.entries set data = $1, updated_at = now() where kind = 'gallery' and id = 'hard-light'", [JSON.stringify(updated)]);
      }
      const { rows: contactSeeded } = await tx.query("select value from studio.settings where key = 'rk_contact_seeded'");
      if (!contactSeeded.length) {
        const { rows: [currentBrand] } = await tx.query("select data from studio.entries where kind = 'brand' and id = 'studio'");
        if (currentBrand?.data && (!currentBrand.data.email || !currentBrand.data.whatsapp)) {
          const updatedBrand = {
            ...currentBrand.data,
            email: currentBrand.data.email || 'rkfashion.lk@gmail.com',
            whatsapp: currentBrand.data.whatsapp || '+94 78 662 2684',
          };
          await tx.query("update studio.entries set data = $1, updated_at = now() where kind = 'brand' and id = 'studio'", [JSON.stringify(updatedBrand)]);
        }
        await tx.query("insert into studio.settings (key, value) values ('rk_contact_seeded', '1')");
      }
      const { rows: cloudSeeded } = await tx.query("select value from studio.settings where key = 'rk_cloudinary_seed_v1'");
      if (!cloudSeeded.length) {
        const { rows: entries } = await tx.query('select kind, id, data from studio.entries');
        for (const row of entries) {
          const updated = migrateEntryImages(row.data);
          if (updated) {
            await tx.query('update studio.entries set data = $1, updated_at = now() where kind = $2 and id = $3', [JSON.stringify(updated), row.kind, row.id]);
          }
        }
        await registerSeedMedia(tx);
        await tx.query("insert into studio.settings (key, value) values ('rk_cloudinary_seed_v1', '1')");
      }
      return rows[0].value;
    }

    const key = randomBytes(32).toString('hex');
    await tx.query("insert into studio.settings (key, value) values ('ip_hash_key', $1)", [key]);
    await tx.query("insert into studio.settings (key, value) values ('rk_contact_seeded', '1')");
    await tx.query("insert into studio.settings (key, value) values ('rk_cloudinary_seed_v1', '1')");
    await tx.query("insert into studio.entries (kind, id, data) values ('brand', 'studio', $1)", [JSON.stringify(seed.brand)]);
    if (process.env.PORTFOLIO_SEED_DEMO !== 'false') {
      for (const kind of kinds) for (const entry of seed[kind]) {
        await tx.query('insert into studio.entries (kind, id, position, data) values ($1, $2, $3, $4)', [kind, entry.id, entry.position, JSON.stringify(entry)]);
      }
      await registerSeedMedia(tx);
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