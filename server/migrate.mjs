import 'dotenv/config';
import { authProvider, setAccount, validateAuthConfig } from './auth.mjs';
import { initialize, openDatabase } from './data.mjs';

const directUrl = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL?.replace('-pooler.', '.');
if (directUrl) process.env.DATABASE_URL = directUrl;

validateAuthConfig();
const db = await openDatabase();
try {
  await initialize(db);
  if (authProvider === 'local' && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const { rows } = await db.query('select email from studio.accounts limit 1');
    if (!rows.length) await setAccount(db, process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  }
  const { rows: tables } = await db.query(
    "select table_name from information_schema.tables where table_schema = 'studio' order by table_name",
  );
  const [{ rows: [entries] }, { rows: [media] }, { rows: [accounts] }] = await Promise.all([
    db.query('select count(*)::int as count from studio.entries'),
    db.query('select count(*)::int as count from studio.media'),
    db.query('select count(*)::int as count from studio.accounts'),
  ]);
  console.log(JSON.stringify({
    tables: tables.map((row) => row.table_name),
    entries: entries.count,
    media: media.count,
    accounts: accounts.count,
  }));
} finally {
  await db.close();
}
