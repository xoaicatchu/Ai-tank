import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const chromium = process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', port = 3100;
// E2E_URL=http://localhost:8080 runs the same tests against a deployed stack
const external = process.env.E2E_URL;
export default defineConfig({
  testDir: 'e2e', timeout: 240_000, workers: 2, fullyParallel: true, reporter: 'list', outputDir: 'test-results',
  use: {
    baseURL: external ?? `http://127.0.0.1:${port}`, trace: 'off', screenshot: 'only-on-failure',
    launchOptions: { ...(existsSync(chromium) ? { executablePath: chromium } : {}), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] },
  },
  webServer: external ? undefined : { command: 'node dist/main.js', cwd: 'apps/server', port, env: { PORT: String(port), GUESTS_PER_HOUR: '1000' }, reuseExistingServer: false },
});
