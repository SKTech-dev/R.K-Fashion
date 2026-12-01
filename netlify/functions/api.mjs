import express from 'express';
import helmet from 'helmet';
import { createServer } from 'node:http';
import { createApi } from '../../server/api.mjs';
import { authProvider, setAccount, validateAuthConfig } from '../../server/auth.mjs';
import { getPortfolio, initialize, openDatabase } from '../../server/data.mjs';

const staticPaths = ['/collections', '/lookbook', '/designs', '/gallery', '/our-story', '/contact'];
const hopHeaders = new Set(['host', 'connection', 'content-length', 'transfer-encoding', 'accept-encoding']);
const responseSkipHeaders = new Set(['set-cookie', 'connection', 'keep-alive', 'transfer-encoding']);

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

let ready = null;

async function boot() {
  validateAuthConfig();
  const db = await openDatabase();
  const ipKey = await initialize(db);
  if (authProvider === 'local' && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const { rows } = await db.query('select email from studio.accounts limit 1');
    if (!rows.length) await setAccount(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  }
  await db.query('delete from studio.sessions where expires_at <= now()');
  await db.query('delete from studio.rate_limits where expires_at <= now()');

  const canonicalOrigin = process.env.SITE_ORIGIN ? new URL(process.env.SITE_ORIGIN).origin : null;
  const originOf = (req) => canonicalOrigin || `${req.protocol}://${req.get('host')}`;

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false, strictTransportSecurity: false }));
  app.use('/api', createApi(db, ipKey));
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${originOf(req)}/sitemap.xml\n`);
  });
  app.get('/sitemap.xml', async (req, res) => {
    const data = await getPortfolio(db);
    const origin = originOf(req);
    const entries = ['/', ...staticPaths, ...data.collections.map(({ id }) => `/collections/${id}`), ...data.designs.map(({ id }) => `/designs/${id}`)];
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.map((url) => `<url><loc>${escapeHtml(origin + url)}</loc></url>`).join('')}</urlset>`,
    );
  });
  app.use((_req, res) => res.status(404).type('text').send('Not found.'));

  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.unref();
      resolve();
    });
  });
  return { port: server.address().port };
}

function getRuntime() {
  if (!ready) {
    ready = boot().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

export default async function handler(req, context) {
  const { port } = await getRuntime();
  const incoming = new URL(req.url);
  const target = `http://127.0.0.1:${port}${incoming.pathname}${incoming.search}`;

  const headers = new Headers();
  for (const [key, value] of req.headers.entries()) {
    if (!hopHeaders.has(key.toLowerCase())) headers.set(key, value);
  }
  headers.set('accept-encoding', 'identity');
  headers.set('x-forwarded-for', context?.ip || req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || '127.0.0.1');
  headers.set('x-forwarded-host', incoming.host);
  headers.set('x-forwarded-proto', incoming.protocol.replace(':', ''));

  const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await req.arrayBuffer();
  const upstream = await fetch(target, { method: req.method, headers, body, redirect: 'manual' });

  const outHeaders = new Headers();
  for (const [key, value] of upstream.headers.entries()) {
    if (!responseSkipHeaders.has(key.toLowerCase())) outHeaders.append(key, value);
  }
  for (const cookie of upstream.headers.getSetCookie()) {
    outHeaders.append('set-cookie', cookie);
  }

  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}
