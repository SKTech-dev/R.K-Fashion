import { defineConfig, devices } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const origin = 'http://127.0.0.1:5187';
const dataDir = mkdtempSync(path.join(tmpdir(), 'forma-test-'));

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  use: { ...devices['Desktop Chrome'], baseURL: origin, reducedMotion: 'reduce', trace: 'retain-on-failure' },
  webServer: {
    command: 'node server/index.mjs --dev --host 127.0.0.1 --port 5187',
    url: `${origin}/api/portfolio`,
    env: {
      PORTFOLIO_DATA_DIR: dataDir, PORTFOLIO_SEED_DEMO: 'true', DATABASE_URL: '', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '',
      CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '',
      ADMIN_AUTH: 'local', ADMIN_EMAIL: 'test-owner@example.com', ADMIN_PASSWORD: 'test-only-studio-password-27', SITE_ORIGIN: origin, COOKIE_SECURE: 'false',
    },
    timeout: 35_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});