import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const chromium = process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', port = 3100;
export default defineConfig({
  testDir: 'e2e', timeout: 240_000, workers: 2, fullyParallel: true, reporter: 'list', outputDir: 'test-results',
  use: {
    baseURL: `http://127.0.0.1:${port}`, trace: 'off', screenshot: 'only-on-failure',
    launchOptions: { ...(existsSync(chromium) ? { executablePath: chromium } : {}), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'node dist/main.js', cwd: 'apps/server', port, env: { PORT: String(port), GUESTS_PER_HOUR: '1000' }, reuseExistingServer: false },
});
