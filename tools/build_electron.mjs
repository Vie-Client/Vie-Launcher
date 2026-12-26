import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const commonOptions = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron', 'original-fs'],
  sourcemap: true,
  logLevel: 'info',
  alias: {
    '@shared': path.resolve(rootDir, 'shared'),
  },
};

await Promise.all([
  esbuild.build({
    ...commonOptions,
    entryPoints: [path.resolve(rootDir, 'electron/main.ts')],
    outfile: path.resolve(rootDir, 'dist-electron/main.js'),
  }),
  esbuild.build({
    ...commonOptions,
    entryPoints: [path.resolve(rootDir, 'electron/preload.ts')],
    outfile: path.resolve(rootDir, 'dist-electron/preload.js'),
  }),
]);
