import { mkdir, copyFile, rm } from 'node:fs/promises';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });

const result = await Bun.build({
  entrypoints: ['src/index.ts'],
  outdir: 'dist',
  target: 'browser',
  format: 'esm',
  minify: true,
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error('Build failed');
}

await copyFile('src/manifest.json', 'dist/manifest.json');
