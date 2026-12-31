import { defineConfig } from '@playwright/test';
const path = process.env.CHROMIUM_PATH;
export default defineConfig({ testDir: 'tests/e2e', use: { baseURL: 'http://localhost:5173', launchOptions: path ? { executablePath: path } : {} },
  webServer: { command: 'npm run build && npm run preview -- --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true } });
