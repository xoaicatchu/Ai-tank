// Bundles the same lobby, match and account code the Nest server runs, with small stand-ins for the framework around it.
import { readFileSync } from 'node:fs';
import { build } from '../server/node_modules/esbuild/lib/main.js';
const shim = new URL('./src/shim.ts', import.meta.url).pathname, here = new URL('.', import.meta.url).pathname;
// texts for the screen stay out: the server never shows any
const mute = { name: 'mute', setup: (b) => b.onLoad({ filter: /packages\/shared\/src\/.*\.ts$/ }, ({ path }) => ({ loader: 'ts', contents: readFileSync(path, 'utf8').replace(/\b(name|desc|role): \{ vi: '(?:[^'\\]|\\.)*', en: '(?:[^'\\]|\\.)*' \}/g, '$1: {} as never') })) };
const r = await build({
  plugins: [mute],
  absWorkingDir: here, entryPoints: ['src/index.ts'], outfile: 'dist/worker.js', bundle: true, minify: true, lineLimit: 400, supported: { 'template-literal': false }, legalComments: 'none', charset: 'utf8', platform: 'neutral', mainFields: ['module', 'main'], format: 'esm', target: 'es2022', tsconfig: '../server/tsconfig.json', metafile: true,
  alias: { '@nestjs/common': shim, '@nestjs/websockets': shim, '@nestjs/jwt': shim, ioredis: shim, zod: new URL('./src/zod.ts', import.meta.url).pathname, 'node:perf_hooks': shim }, nodePaths: ['../server/node_modules'], external: ['node:*', 'cloudflare:workers'], logLevel: 'info',
});
if (process.argv.includes('--why')) console.log(Object.entries(Object.values(r.metafile.outputs)[0].inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput).slice(0, 25).map(([k, v]) => `${v.bytesInOutput} ${k}`).join('\n'));
