import { defineConfig, devices } from '@playwright/test';

// Osobny port to osobna baza, więc części testów można uruchamiać równolegle.
const PORT = Number(process.env.E2E_PORT || 3199);
const DATA_DIR = `.e2e-data/${PORT}`;

/** Testy klikane na zbudowanej aplikacji (`npm run build`), z własną bazą czyszczoną przy starcie. */
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}`,
    locale: 'pl-PL',
    colorScheme: 'light',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: `node -e "fs.rmSync('${DATA_DIR}',{recursive:true,force:true})" && node dist-server/index.js`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    env: { PORT: String(PORT), DB_PATH: `${DATA_DIR}/test.db`, SETUP_TOKEN: '' }
  }
});
