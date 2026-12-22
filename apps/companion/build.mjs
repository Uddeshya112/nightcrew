// Bundles the companion into one file and packs it, with its assets, into the web app's download.

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { zipSync } from 'fflate';

const here = new URL('./', import.meta.url);
const out = await build({
  entryPoints: [new URL('src/main.ts', here).pathname],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  write: false,
});
const files = { 'nightcrew-companion/companion.mjs': out.outputFiles[0].contents };
for (const name of await readdir(new URL('assets/', here))) {
  const raw = await readFile(new URL(`assets/${name}`, here));
  // Windows batch files need Windows line ends whatever git did to them.
  files[`nightcrew-companion/${name}`] = /\.(bat|txt)$/.test(name)
    ? Buffer.from(raw.toString('utf8').replace(/\r?\n/g, '\r\n'))
    : raw;
}
await mkdir(new URL('dist/', here), { recursive: true });
await writeFile(new URL('dist/companion.mjs', here), out.outputFiles[0].contents);
await mkdir(new URL('../web/public/', here), { recursive: true });
await writeFile(new URL('../web/public/companion.zip', here), zipSync(files, { mtime: '2026-01-01' }));
console.log('companion.zip written');
