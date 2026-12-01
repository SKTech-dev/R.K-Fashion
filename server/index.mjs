import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi } from './api.mjs';
import { authProvider, setAccount, validateAuthConfig } from './auth.mjs';
import { dataDir, getPortfolio, initialize, mediaDir, openDatabase } from './data.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const dev = args.includes('--dev');
function argument(name) {
  const equal = args.find((value) => value.startsWith(`${name}=`));
  if (equal) return equal.slice(name.length + 1);
  const index = args.indexOf(name);
  const next = args[index + 1];
  return index >= 0 && next && !next.startsWith('--') ? next : undefined;
}
const port = Number(argument('--port') || process.env.PORT || (dev ? 5173 : 4173));
const explicitHost = argument('--host') || process.env.HOST;
const host = explicitHost || (dev ? '127.0.0.1' : '0.0.0.0');
const canonicalOrigin = process.env.SITE_ORIGIN ? new URL(process.env.SITE_ORIGIN).origin : null;
const httpsOnly = canonicalOrigin?.startsWith('https:');
const paths = {
  '/collections': ['Collections', 'Explore seasonal collections by the studio, from black wool tailoring to washed linen.'],
  '/lookbook': ['Lookbook', 'Explore clothing silhouettes in context and full-screen campaign photography.'],
  '/designs': ['Design Index', 'Discover individual designs, materials, colorways, and sizing.'],
  '/gallery': ['Gallery', 'Campaign photography, studio details, and behind-the-scenes images.'],
  '/our-story': ['Our Story', ''],
  '/contact': ['Contact', 'Get in touch about designs, collaborations, and seasonal collections.'],
};

function pageMetadata(pathname, data) {
  let canonical = pathname.replace(/\/+$/, '') || '/';
  if (canonical === '/about') canonical = '/our-story';
  const { brand } = data;
  let image = data.banners[0]?.image || brand.storyImage;
  let noIndex = canonical.startsWith('/admin');
  let status = 200;
  let title = '';
  let description = brand.description;
  if (noIndex) title = 'Studio Administration';
  else if (canonical === '/our-story') { title = 'Our Story'; description = brand.storyIntro; image = brand.storyImage; }
  else if (Object.hasOwn(paths, canonical)) [title, description] = paths[canonical];
  else if (canonical !== '/') {
    const match = canonical.match(/^\/(collections|designs)\/([a-z0-9-]+)$/);
    const record = match ? data[match[1]].find((entry) => entry.id === match[2]) : null;
    if (record) { title = record.name; description = record.description; image = record.image || record.images?.[0]?.url || image; }
    else { title = 'Page not found'; noIndex = true; status = 404; }
  }
  return { canonical, title: title ? `${title} | ${brand.name} Studio` : `${brand.name} Studio | ${brand.tagline}`, description, image, noIndex, status };
}

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const jsonForHtml = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
const originOf = (req) => canonicalOrigin || `${req.protocol}://${req.get('host')}`;

async function start() {
  validateAuthConfig();
  if (!dev && authProvider === 'supabase' && !httpsOnly) throw new Error('Hosted authentication requires an HTTPS SITE_ORIGIN.');
  const template = dev ? '' : await readFile(path.join(root, 'dist', 'index.html'), 'utf8');
  const inlineHashes = [...template.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((match) => `'sha256-${createHash('sha256').update(match[1]).digest('base64')}'`);
  const db = await openDatabase();
  const ipKey = await initialize(db);
  if (authProvider === 'local' && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const { rows } = await db.query('select email from studio.accounts limit 1');
    if (!rows.length) await setAccount(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  }
  const maintenance = async () => {
    await db.query('delete from studio.sessions where expires_at <= now()');
    await db.query('delete from studio.rate_limits where expires_at <= now()');
  };
  await maintenance();
  const cleanup = setInterval(() => void maintenance().catch((error) => console.error('Studio cleanup:', error.message)), 60 * 60_000).unref();

  const app = express();
  const server = createServer(app);
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));
  app.use(helmet({
    strictTransportSecurity: httpsOnly ? undefined : false,
    contentSecurityPolicy: dev ? false : { directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'", ...inlineHashes], styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'https:', 'data:', 'blob:'], fontSrc: ["'self'", 'data:'], connectSrc: ["'self'"],
      objectSrc: ["'none'"], frameSrc: ["'none'"], frameAncestors: ["'none'"], formAction: ["'self'"], upgradeInsecureRequests: httpsOnly ? [] : null,
    } },
  }));
  app.use('/admin', (_req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
  app.use('/api', createApi(db, ipKey));
  app.use('/media', express.static(mediaDir, { immutable: true, maxAge: '1y', index: false, fallthrough: false }));
  app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${originOf(req)}/sitemap.xml\n`));
  app.get('/sitemap.xml', async (req, res) => {
    const data = await getPortfolio(db);
    const origin = originOf(req);
    const entries = ['/', ...Object.keys(paths), ...data.collections.map(({ id }) => `/collections/${id}`), ...data.designs.map(({ id }) => `/designs/${id}`)];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.map((url) => `<url><loc>${escapeHtml(origin + url)}</loc></url>`).join('')}</urlset>`);
  });

  let vite;
  if (dev) {
    const { createServer: createVite, normalizePath } = await import('vite');
    const allowedHosts = process.env.DEV_ALLOWED_HOSTS?.split(',').map((host) => host.trim()).filter(Boolean);
    const privatePaths = [dataDir, path.join(root, 'server'), path.join(root, 'supabase')].map((dir) => `${normalizePath(dir)}/**`);
    vite = await createVite({ root, server: { middlewareMode: true, cors: false, allowedHosts, hmr: { server }, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', ...privatePaths] } } });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(root, 'dist'), { index: false, redirect: false, maxAge: '1h' }));
    app.get(/.*/, async (req, res) => {
      if (!req.accepts('html') || /\.[a-z0-9]+$/i.test(req.path)) return res.sendStatus(404);
      const data = await getPortfolio(db);
      const page = pageMetadata(req.path, data);
      const origin = originOf(req);
      const url = `${origin}${page.canonical}`;
      const meta = { description: page.description, 'og:title': page.title, 'og:description': page.description, 'og:image': new URL(page.image, origin).href, 'og:url': url, robots: page.noIndex ? 'noindex, nofollow' : 'index, follow' };
      const tags = Object.entries(meta).map(([key, value]) => `<meta ${key.startsWith('og:') ? 'property' : 'name'}="${key}" content="${escapeHtml(value)}" />`).join('\n');
      const html = template.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(page.title)}</title>`)
        .replace(/<meta (?:name="description"|property="og:(?:title|description|image)")[^>]*>/g, '')
        .replace('</head>', () => `${tags}\n<link rel="canonical" href="${escapeHtml(url)}" /></head>`)
        .replace('<div id="root"></div>', () => `<script type="application/json" id="portfolio-data">${jsonForHtml(data)}</script><div id="root"></div>`);
      res.set('Cache-Control', 'no-cache').status(page.status).type('html').send(html);
    });
  }

  app.use((error, _req, res, _next) => {
    if (error.status === 404) return res.sendStatus(404);
    console.error('Studio server:', error.message);
    res.status(500).type('text').send('The studio server encountered an error.');
  });

  const displayHost = host === '0.0.0.0' || host === '::' || (!explicitHost && host === '127.0.0.1') ? 'localhost' : host;
  server.listen(port, host, () => console.log(`FORMA Studio running at http://${displayHost}:${server.address().port}`));
  const close = async () => {
    clearInterval(cleanup);
    if (vite) await vite.close();
    server.closeAllConnections();
    server.close(async () => { await db.close(); process.exit(0); });
  };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
}

start().catch((error) => { console.error(`Could not start FORMA Studio: ${error.message}`); process.exit(1); });