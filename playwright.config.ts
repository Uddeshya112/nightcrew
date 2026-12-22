import { defineConfig } from '@playwright/test';

const port = 3200;
export const TEST_ENV = {
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5432/nightcrew_test',
  APP_SECRET: 'test-app-secret-test-app-secret-test',
  OWNER_KEY: 'test-owner-key-test-owner-key',
  CRON_SECRET: 'test-cron-secret-test-cron-secret',
  PUBLIC_URL: `http://127.0.0.1:${port}`,
  YOUTUBE_API: 'http://127.0.0.1:9911/yt',
  ANALYTICS_API: 'http://127.0.0.1:9911/analytics',
  GOOGLE_TOKEN_URL: 'http://127.0.0.1:9911/token',
  YOUTUBE_WEB: 'http://127.0.0.1:9911/web',
  GEMINI_API: 'http://127.0.0.1:9911/gemini',
};

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: TEST_ENV.PUBLIC_URL,
    launchOptions: { executablePath: process.env.CHROME_PATH },
    trace: 'retain-on-failure',
  },
  webServer: [
    { command: 'node --experimental-strip-types --no-warnings e2e/fakes.ts', port: 9911, reuseExistingServer: false },
    {
      command: `node scripts/migrate.mjs && npm run start -w @nightcrew/web -- -p ${port}`,
      url: `${TEST_ENV.PUBLIC_URL}/api/health`,
      env: TEST_ENV,
      reuseExistingServer: false,
      stdout: 'pipe',
    },
  ],
});
