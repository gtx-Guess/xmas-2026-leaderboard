import { defineConfig, devices } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

/**
 * End-to-end smoke tests against the production build (`npm run build && node dist/server/index.js`).
 * Every run gets a fresh, empty DATA_DIR, so the specs can assume they own the whole party.
 * Specs share that one server, so they run serially (workers: 1) in file order.
 */
const PORT = 3210;
export const BASE_URL = `http://localhost:${PORT}`;

// Created once by the main Playwright process; workers re-import this file and reuse the env value.
const dataDir =
  process.env.E2E_DATA_DIR ??
  (process.env.E2E_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), `xmas-e2e-${Date.now()}-`)));

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    launchOptions: {
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && node dist/server/index.js',
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: {
      PORT: String(PORT),
      ADMIN_PIN: '2204',
      // Tests expect the generic heading, whatever a local .env says.
      PARTY_NAME: '',
      PUBLIC_URL: BASE_URL,
      DATA_DIR: dataDir,
    },
  },
});
