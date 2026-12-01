import { authProvider, setAccount } from './auth.mjs';
import { initialize, openDatabase } from './data.mjs';

const email = process.argv[2] || process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (authProvider !== 'local' || !email || !password) {
  console.error('For local auth, provide an email argument and an ADMIN_PASSWORD environment variable (at least 12 characters). For hosted auth, assign an administrator in Supabase.');
  process.exit(1);
}

const db = await openDatabase();
try {
  await initialize(db);
  const account = await setAccount(db, email, password);
  console.log(`Studio access set for ${account}. Existing sessions for this account were revoked.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally { await db.close(); }