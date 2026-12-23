import { defineConfig, devices } from '@playwright/test';

const server = (port: number, env: Record<string, string>) => ({
  command: `pnpm exec next start --port ${port}`,
  url: `http://localhost:${port}`,
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
  env: {
    // API zeigt ins Leere – alle API-Aufrufe werden im Test abgefangen.
    API_INTERNAL_URL: 'http://127.0.0.1:9',
    PUBLIC_DASHBOARD_URL: 'https://yukora.example',
    LEGAL_OPERATOR_NAME: 'Erika Muster',
    LEGAL_CONTACT_EMAIL: 'kontakt@example.com',
    ...env,
  },
});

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
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
      },
    },
  ],
  webServer: [
    server(3100, { LEGAL_OPERATOR_ADDRESS: 'Musterweg 1, 12345 Musterstadt' }),
    // Unvollständige Betreiberangaben für den Hinweis auf den Rechtsseiten
    server(3101, { LEGAL_OPERATOR_ADDRESS: '' }),
  ],
});
