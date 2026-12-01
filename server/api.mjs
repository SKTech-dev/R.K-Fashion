import express from 'express';
import { randomUUID } from 'node:crypto';
import { access, mkdir, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import { authenticate, cloud, currentAdmin, rateLimit, signOut } from './auth.mjs';
import { cloudinaryEnabled, deleteFromCloudinary, uploadToCloudinary } from './cloudinary.mjs';
import { getPortfolio, kinds, lockContent, mediaDir } from './data.mjs';
import { brandSchema, entrySchemas, HttpError, inquirySchema, inquiryUpdateSchema, mediaUpdateSchema, validate, visitSchema } from './validation.mjs';

const uploadType = ['image/jpeg', 'image/png', 'image/webp'];
const storageBucket = process.env.SUPABASE_STORAGE_BUCKET || 'portfolio-media';
const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const inquirySelect = 'id, name, email, message, design, read, received_at as "receivedAt"';
const mediaSelect = 'id, name, url, width, height, bytes, created_at as "createdAt"';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const externalStorage = cloud?.storage.from(storageBucket);

function sameOrigin(req, _res, next) {
  if (['GET', 'HEAD'].includes(req.method)) return next();
  const fetchSite = req.get('sec-fetch-site');
  const origin = req.get('origin');
  if (fetchSite && !['same-origin', 'none'].includes(fetchSite)) return next(new HttpError(403, 'This request must come from the studio website.'));
  if (origin) {
    try {
      const url = new URL(origin);
      const host = req.app.get('trust proxy') ? req.get('x-forwarded-host')?.split(',')[0].trim() || req.get('host') : req.get('host');
      const expected = process.env.SITE_ORIGIN ? url.origin === new URL(process.env.SITE_ORIGIN).origin : url.host === host;
      if (!expected) throw new Error('Unexpected origin');
    } catch { return next(new HttpError(403, 'This request must come from the studio website.')); }
  }
  return next();
}

function entryKind(value) {
  if (!kinds.includes(value)) throw new HttpError(404, 'Content section not found.');
  return value;
}

function checkUuid(value) {
  if (!uuid.test(value)) throw new HttpError(404, 'Record not found.');
  return value;
}

async function checkImages(tx, images) {
  for (const url of new Set(images)) {
    if (url.startsWith('/images/')) {
      try { await access(path.join(publicDir, url.slice(1))); }
      catch { throw new HttpError(400, 'A selected image could not be found.'); }
    } else if (url.startsWith('/media/') || (externalStorage && url.startsWith(externalStorage.getPublicUrl('').data.publicUrl))) {
      const { rows } = await tx.query('select 1 from studio.media where url = $1', [url]);
      if (!rows.length) throw new HttpError(400, 'A selected upload no longer exists.');
    }
  }
}

function uploadName(input) {
  let name = input || 'Studio photograph';
  try { name = decodeURIComponent(name); } catch { /* Use the raw filename when decoding fails. */ }
  return (name.split(/[\\/]/).pop() || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 140) || 'Studio photograph';
}

export function createApi(db, ipKey) {
  const router = express.Router({ caseSensitive: true });
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.use(sameOrigin);
  router.use(express.json({ limit: '128kb', strict: true }));
  router.use((req, _res, next) => {
    if (['POST', 'PUT', 'PATCH'].includes(req.method) && !(req.method === 'POST' && req.path === '/admin/media') && !req.is('application/json')) return next(new HttpError(415, 'Use an application/json request.'));
    next();
  });

  router.get('/portfolio', async (_req, res) => res.json(await getPortfolio(db)));

  router.post('/contact', async (req, res) => {
    await rateLimit(db, ipKey, 'contact', req.ip, 6, 15 * 60_000);
    if (typeof req.body?.website === 'string' && req.body.website.trim()) return res.status(201).json({ ok: true });
    const { name, email, message, designId } = validate(inquirySchema, req.body);
    let design = '';
    if (designId) {
      const { rows: [entry] } = await db.query("select data->>'name' as name from studio.entries where kind = 'designs' and id = $1", [designId]);
      design = entry?.name || '';
    }
    await db.query('insert into studio.inquiries (id, name, email, message, design) values ($1, $2, $3, $4, $5)', [randomUUID(), name, email, message, design]);
    res.status(201).json({ ok: true });
  });

  router.post('/visit', async (req, res) => {
    validate(visitSchema, req.body);
    await rateLimit(db, ipKey, 'views', req.ip, 90, 5 * 60_000);
    await db.query(`insert into studio.daily_views (day) values ((now() at time zone 'UTC')::date)
      on conflict (day) do update set views = studio.daily_views.views + 1`);
    res.json({ ok: true });
  });

  router.get('/admin/session', async (req, res) => res.json({ user: await currentAdmin(db, req) }));
  router.post('/admin/login', async (req, res) => res.json({ user: await authenticate(db, ipKey, req, res) }));
  router.post('/admin/logout', async (req, res) => { await signOut(db, req, res); res.json({ ok: true }); });
  router.use('/admin', async (req, _res, next) => {
    if (!await currentAdmin(db, req)) throw new HttpError(401, 'Please sign in to continue.');
    next();
  });

  router.get('/admin/overview', async (_req, res) => {
    const [{ rows: counts }, { rows: [inquiries] }, { rows: views }] = await Promise.all([
      db.query('select kind, count(*)::int as count from studio.entries group by kind'),
      db.query('select count(*)::int as inquiries, (count(*) filter (where not read))::int as unread from studio.inquiries'),
      db.query(`select dates.day::date::text as day, coalesce(v.views, 0) as views
        from generate_series((now() at time zone 'UTC')::date - 6, (now() at time zone 'UTC')::date, interval '1 day') dates(day)
        left join studio.daily_views v on v.day = dates.day::date order by dates.day`),
    ]);
    res.json({ collections: 0, designs: 0, gallery: 0, ...Object.fromEntries(counts.map((row) => [row.kind, row.count]).filter(([kind]) => ['collections', 'designs', 'gallery'].includes(kind))), ...inquiries, views });
  });

  router.get('/admin/content', async (_req, res) => res.json(await getPortfolio(db)));
  router.put('/admin/brand', async (req, res) => {
    const brand = validate(brandSchema, req.body);
    await db.transaction(async (tx) => {
      await lockContent(tx);
      await checkImages(tx, [brand.storyImage]);
      await tx.query("update studio.entries set data = $1, updated_at = now() where kind = 'brand' and id = 'studio'", [JSON.stringify(brand)]);
    });
    res.json(brand);
  });

  const changeEntry = async (req, res) => {
    const kind = entryKind(req.params.kind);
    const entry = validate(entrySchemas[kind], req.body);
    const changing = req.method === 'PUT';
    const saved = await db.transaction(async (tx) => {
      await lockContent(tx);
      if (kind === 'designs') {
        const { rows } = await tx.query("select 1 from studio.entries where kind = 'collections' and id = $1", [entry.collectionId]);
        if (!rows.length) throw new HttpError(400, 'Choose an existing collection for this design.');
      }
      await checkImages(tx, kind === 'designs' ? entry.images.map(({ url }) => url) : [entry.image]);
      let id = req.params.id;
      if (!changing) {
        const slug = (entry.name || entry.headline).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 65).replace(/-+$/g, '');
        id = slug || `edition-${randomUUID().slice(0, 8)}`;
        const { rows } = await tx.query('select 1 from studio.entries where kind = $1 and id = $2', [kind, id]);
        if (rows.length) id = `${id}-${randomUUID().slice(0, 8)}`;
      }
      const record = { ...entry, id };
      const { rows } = await tx.query(changing
        ? 'update studio.entries set position = $3, data = $4, updated_at = now() where kind = $1 and id = $2 returning id'
        : 'insert into studio.entries (kind, id, position, data) values ($1, $2, $3, $4) returning id', [kind, id, entry.position, JSON.stringify(record)]);
      if (!rows.length) throw new HttpError(404, 'Content could not be found. Refresh the page to see the latest records.');
      return record;
    });
    res.status(changing ? 200 : 201).json(saved);
  };
  router.post('/admin/content/:kind', changeEntry);
  router.put('/admin/content/:kind/:id', changeEntry);

  router.delete('/admin/content/:kind/:id', async (req, res) => {
    const kind = entryKind(req.params.kind);
    const id = req.params.id;
    await db.transaction(async (tx) => {
      await lockContent(tx);
      if (kind === 'collections') {
        const { rows } = await tx.query("select 1 from studio.entries where kind = 'designs' and data->>'collectionId' = $1 limit 1", [id]);
        if (rows.length) throw new HttpError(409, 'Move or delete the designs in this collection before removing it.');
      }
      const { rows } = await tx.query('delete from studio.entries where kind = $1 and id = $2 returning id', [kind, id]);
      if (!rows.length) throw new HttpError(404, 'This item no longer exists.');
    });
    res.json({ ok: true });
  });

  router.get('/admin/inquiries', async (req, res) => {
    const offset = Math.max(0, Math.min(100_000, Number.parseInt(String(req.query.offset || 0), 10) || 0));
    const [{ rows: items }, { rows: [count] }] = await Promise.all([
      db.query(`select ${inquirySelect} from studio.inquiries order by received_at desc, id desc limit 25 offset $1`, [offset]),
      db.query('select count(*)::int as total from studio.inquiries'),
    ]);
    res.json({ items, total: count.total });
  });
  router.patch('/admin/inquiries/:id', async (req, res) => {
    const id = checkUuid(req.params.id);
    const { read } = validate(inquiryUpdateSchema, req.body);
    const { rows: [inquiry] } = await db.query(`update studio.inquiries set read = $1 where id = $2 returning ${inquirySelect}`, [read, id]);
    if (!inquiry) throw new HttpError(404, 'This inquiry no longer exists.');
    res.json(inquiry);
  });
  router.delete('/admin/inquiries/:id', async (req, res) => {
    await db.query('delete from studio.inquiries where id = $1', [checkUuid(req.params.id)]);
    res.json({ ok: true });
  });

  router.get('/admin/media', async (_req, res) => {
    const { rows } = await db.query(`select ${mediaSelect} from studio.media order by created_at desc`);
    res.json(rows);
  });
  router.post('/admin/media', express.raw({ type: uploadType, limit: '12mb', inflate: false }), async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new HttpError(415, 'Upload a JPEG, PNG, or WebP image.');
    const pipeline = sharp(req.body, { limitInputPixels: 28_000_000, failOn: 'error' });
    let output;
    try {
      const source = await pipeline.metadata();
      if (!['jpeg', 'png', 'webp'].includes(source.format) || source.pages > 1) throw new Error('Unsupported image format');
      output = await pipeline.rotate().resize({ width: 2100, height: 2100, fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
    } catch { throw new HttpError(422, 'This file is not a supported still image or is too large to process.'); }
    const id = randomUUID();
    const name = uploadName(req.get('x-file-name'));
    const objectKey = `${id}.webp`;
    let storedKey = objectKey;
    let url = `/media/${objectKey}`;
    const storage = cloudinaryEnabled ? 'cloudinary' : externalStorage ? 'supabase' : 'local';
    if (storage === 'cloudinary') {
      try {
        const uploaded = await uploadToCloudinary(output.data, id, { filename: objectKey });
        storedKey = uploaded.publicId;
        url = uploaded.url;
      } catch {
        throw new HttpError(503, 'Cloudinary image storage is not available. Check your Cloudinary credentials.');
      }
    } else if (storage === 'supabase') {
      const { error } = await externalStorage.upload(objectKey, output.data, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
      if (error) throw new HttpError(503, 'Cloud image storage is not available. Check the configured bucket.');
      url = externalStorage.getPublicUrl(objectKey).data.publicUrl;
    } else {
      await mkdir(mediaDir, { recursive: true, mode: 0o700 });
      await writeFile(path.join(mediaDir, objectKey), output.data, { mode: 0o600, flag: 'wx' });
    }
    try {
      const { rows: [media] } = await db.query(`insert into studio.media (id, object_key, name, url, storage, width, height, bytes) values ($1,$2,$3,$4,$5,$6,$7,$8) returning ${mediaSelect}`, [id, storedKey, name, url, storage, output.info.width, output.info.height, output.info.size]);
      res.status(201).json(media);
    } catch (error) {
      if (storage === 'cloudinary') await deleteFromCloudinary(storedKey).catch(() => undefined);
      else if (storage === 'supabase') await externalStorage.remove([objectKey]);
      else await unlink(path.join(mediaDir, objectKey)).catch(() => undefined);
      throw error;
    }
  });

  router.patch('/admin/media/:id', async (req, res) => {
    const id = checkUuid(req.params.id);
    const { name } = validate(mediaUpdateSchema, req.body);
    const { rows: [media] } = await db.query(`update studio.media set name = $1 where id = $2 returning ${mediaSelect}`, [name, id]);
    if (!media) throw new HttpError(404, 'This upload no longer exists.');
    res.json(media);
  });

  router.delete('/admin/media/:id', async (req, res) => {
    const id = checkUuid(req.params.id);
    await db.transaction(async (tx) => {
      await lockContent(tx);
      const { rows: [asset] } = await tx.query('select object_key, url, storage from studio.media where id = $1', [id]);
      if (!asset) throw new HttpError(404, 'This upload no longer exists.');
      const { rows: [used] } = await tx.query(`select kind, coalesce(data->>'name', data->>'headline', 'Brand information') as name from studio.entries
        where data->>'image' = $1 or data->>'storyImage' = $1 or exists (select 1 from jsonb_array_elements(coalesce(data->'images', '[]'::jsonb)) photo where photo->>'url' = $1) limit 1`, [asset.url]);
      if (used) throw new HttpError(409, `Remove this image from ${used.name} before deleting it.`);
      if (asset.storage === 'cloudinary') {
        try { await deleteFromCloudinary(asset.object_key); }
        catch { throw new HttpError(503, 'Cloudinary image storage is not available.'); }
      } else if (asset.storage === 'supabase') {
        const result = await externalStorage?.remove([asset.object_key]);
        if (!result || result.error) throw new HttpError(503, 'Cloud image storage is not available.');
      } else await unlink(path.join(mediaDir, asset.object_key)).catch((error) => { if (error.code !== 'ENOENT') throw error; });
      await tx.query('delete from studio.media where id = $1', [id]);
    });
    res.json({ ok: true });
  });

  router.use((_req, _res, next) => next(new HttpError(404, 'Studio API route not found.')));
  router.use((error, _req, res, _next) => {
    if (error instanceof HttpError) { res.status(error.status).json({ error: error.message }); return; }
    if (error.status === 413) { res.status(413).json({ error: 'The upload is too large. Images must be 12 MB or smaller.' }); return; }
    if (error.status === 400 || error.status === 415) { res.status(error.status).json({ error: 'The request could not be read.' }); return; }
    console.error('Studio API:', error.message);
    res.status(500).json({ error: 'The studio server could not complete the request. Please try again.' });
  });
  return router;
}