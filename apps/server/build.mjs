import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
// Workspace packages are TypeScript sources and get bundled. Everything from npm stays external.
const { dependencies } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
await build({ entryPoints: ['src/main.ts'], outfile: 'dist/main.js', bundle: true, platform: 'node', format: 'esm', target: 'node22', sourcemap: true, external: Object.keys(dependencies).flatMap((d) => [d, `${d}/*`]), logLevel: 'info' });
