import { defineConfig, devices } from '@playwright/test';

/**
 * E2E-Tests gegen das gebaute Dashboard. Die API wird nicht benötigt: Requests an /api/*
 * werden in den Tests per page.route() beantwortet, damit die Tests deterministisch laufen.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  // Tests prüfen deutsche Beschriftungen – Browsersprache fest auf Deutsch
  use: { baseURL: 'http://localhost:3100', trace: 'retain-on-failure', locale: 'de-DE' },
  // PW_CHANNEL=msedge/chrome nutzt einen installierten Browser statt des gebündelten Chromium.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}) } }],
  webServer: {
    command: 'pnpm exec next start --port 3100',
    url: 'http://localhost:3100',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // API zeigt ins Leere – alle API-Aufrufe werden im Test abgefangen.
    env: { API_INTERNAL_URL: 'http://127.0.0.1:9' },
  },
});
