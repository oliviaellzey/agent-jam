import { defineConfig, devices } from '@playwright/test';

// E2E tests run against demo mode (no Supabase needed). Supabase security is
// tested separately with `npm run test:rls`.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5199', trace: 'off' },
  webServer: { command: 'npx vite --mode demo --port 5199 --strictPort', url: 'http://localhost:5199', reuseExistingServer: true, timeout: 60_000 },
  projects: [
    { name: 'phone', use: { ...devices['iPhone 13'], browserName: 'chromium', viewport: { width: 375, height: 812 } } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 860 } } },
  ],
});
