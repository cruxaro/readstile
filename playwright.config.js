import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './browser',
  workers: 1,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:8087', viewport: { width: 1440, height: 950 } },
  webServer: { command: 'npm start', url: 'http://127.0.0.1:8087', reuseExistingServer: false },
});
