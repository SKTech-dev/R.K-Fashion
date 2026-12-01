import 'dotenv/config';
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import WebSocket from 'ws';
import { HttpError, loginSchema, validate } from './validation.mjs';

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const cookie = 'forma_studio_session';
const sessionDuration = 8 * 60 * 60 * 1000;
const supaOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, realtime: { transport: WebSocket } };
const digest = (value) => createHash('sha256').update(value).digest('hex');
const hashSubject = (key, value) => createHmac('sha256', key).update(value).digest('hex');

export const authProvider = process.env.ADMIN_AUTH || 'local';
export const cloud = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, supaOptions) : null;

export function validateAuthConfig() {
  if (!['local', 'supabase'].includes(authProvider)) throw new Error('ADMIN_AUTH must be local or supabase.');
  if (authProvider === 'supabase' && (!cloud || !process.env.SUPABASE_ANON_KEY)) throw new Error('Supabase Auth requires SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY.');
}

export async function setAccount(db, email, password) {
  const credentials = validate(loginSchema, { email, password });
  if (credentials.password.length < 12) throw new Error('Use an administrator password of at least 12 characters.');
  const salt = randomBytes(24).toString('hex');
  const key = await derive(password, salt, 64, options);
  await db.transaction(async (tx) => {
    await tx.query(`insert into studio.accounts (email, password_hash, role) values ($1,$2,'admin')
      on conflict (email) do update set password_hash = excluded.password_hash`, [credentials.email, `${salt}:${key.toString('hex')}`]);
    await tx.query("delete from studio.sessions where email = $1 and auth_provider = 'local'", [credentials.email]);
  });
  return credentials.email;
}

function cookieToken(req) {
  const token = (req.headers.cookie || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${cookie}=`))?.slice(cookie.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : '';
}

function cookieFlags(req) {
  const secure = req.secure || process.env.SITE_ORIGIN?.startsWith('https:') || process.env.COOKIE_SECURE === 'true';
  return { httpOnly: true, secure, sameSite: 'strict', path: '/api/admin' };
}

function hostedAdmin(user) {
  return user?.app_metadata?.role === 'admin' && (!user.banned_until || new Date(user.banned_until).valueOf() <= Date.now());
}

export async function rateLimit(db, key, scope, subject, max, windowMs) {
  const bucket = Math.floor(Date.now() / windowMs);
  const end = new Date((bucket + 1) * windowMs);
  const { rows: [row] } = await db.query(`insert into studio.rate_limits (scope, subject, bucket, attempts, expires_at)
    values ($1,$2,$3,1,$4) on conflict (scope,subject,bucket) do update set attempts = least(studio.rate_limits.attempts + 1, $5) returning attempts`, [scope, hashSubject(key, subject), bucket, end, max + 1]);
  if (row.attempts > max) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.');
}

export async function authenticate(db, ipKey, req, res) {
  await rateLimit(db, ipKey, 'login-ip', req.ip, 12, 15 * 60_000);
  const { email, password } = validate(loginSchema, req.body);
  await rateLimit(db, ipKey, 'login-account', email, 8, 15 * 60_000);
  let providerId = null;
  if (authProvider === 'supabase') {
    const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, supaOptions);
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !hostedAdmin(data.user)) throw new HttpError(401, 'Email or password is incorrect, or this account has no studio access.');
    providerId = data.user.id;
  } else {
    const { rows: [account] } = await db.query('select password_hash, role from studio.accounts where email = $1', [email]);
    const [salt, expected] = (account?.password_hash || `${'a'.repeat(48)}:${'0'.repeat(128)}`).split(':');
    const actual = await derive(password, salt, 64, options);
    if (!timingSafeEqual(actual, Buffer.from(expected, 'hex')) || account?.role !== 'admin') throw new HttpError(401, 'Email or password is incorrect, or this account has no studio access.');
  }
  const existing = cookieToken(req);
  if (existing) await db.query('delete from studio.sessions where token_hash = $1', [digest(existing)]);
  const token = randomBytes(32).toString('hex');
  await db.query(`insert into studio.sessions (token_hash, email, role, auth_provider, provider_user_id, expires_at)
    values ($1,$2,'admin',$3,$4,$5)`, [digest(token), email, authProvider, providerId, new Date(Date.now() + sessionDuration)]);
  res.cookie(cookie, token, { ...cookieFlags(req), maxAge: sessionDuration });
  return { email, role: 'admin' };
}

export async function currentAdmin(db, req) {
  const token = cookieToken(req);
  if (!token) return null;
  const { rows: [session] } = await db.query(`select email, role, auth_provider, provider_user_id from studio.sessions
    where token_hash = $1 and expires_at > now() and auth_provider = $2`, [digest(token), authProvider]);
  if (!session || session.role !== 'admin') return null;
  if (authProvider === 'supabase') {
    const { data, error } = await cloud.auth.admin.getUserById(session.provider_user_id);
    if (error && error.status !== 404) throw new HttpError(503, 'The studio could not verify your session. Please try again.');
    if (!hostedAdmin(data?.user)) return null;
    return { email: data.user.email, role: 'admin' };
  }
  const { rows } = await db.query("select 1 from studio.accounts where email = $1 and role = 'admin'", [session.email]);
  return rows.length ? { email: session.email, role: 'admin' } : null;
}

export async function signOut(db, req, res) {
  const token = cookieToken(req);
  if (token) await db.query('delete from studio.sessions where token_hash = $1', [digest(token)]);
  res.clearCookie(cookie, cookieFlags(req));
}