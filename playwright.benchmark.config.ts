import { defineConfig } from '@playwright/test';
import original from './playwright.config';

export default defineConfig({
  ...original,
  testDir: './tests/benchmarks',
  workers: 1,
  timeout: 120000,
  use: { ...original.use, baseURL: 'http://127.0.0.1:4187', viewport: { width: 1024, height: 768 } },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js dev --host 127.0.0.1 --port 4187 --strictPort',
    url: 'http://127.0.0.1:4187',
    reuseExistingServer: false
  }
});
