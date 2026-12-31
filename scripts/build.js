import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const xpi = resolve('dist', 'zotero-altmetric-' + manifest.version + '.xpi');
mkdirSync('dist', { recursive: true });
rmSync('build', { recursive: true, force: true });
mkdirSync('build');
const files = ['manifest.json', 'LICENSE', 'NOTICE'];
for (const file of files) copyFileSync(file, 'build/' + file);
for (const dir of ['icons', 'locale']) cpSync(dir, 'build/' + dir, { recursive: true });
// Zotero centers section icons at their intrinsic size, clipping a 64px PNG.
const logo = readFileSync('icons/altmetric.png').toString('base64');
for (const size of [16, 20]) {
  writeFileSync(
    'build/icons/' + size + '.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      size +
      '" height="' +
      size +
      '" viewBox="0 0 64 64"><image width="64" height="64" href="data:image/png;base64,' +
      logo +
      '"/></svg>'
  );
}
await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  globalName: 'Altmetric',
  target: 'firefox140',
  loader: { '.css': 'text' },
  outfile: 'build/bootstrap.js',
  footer: { js: readFileSync('bootstrap.js', 'utf8') },
});
rmSync(xpi, { force: true });
execFileSync(
  'zip',
  ['-q', '-X', '-r', xpi, 'bootstrap.js', ...files, 'icons', 'locale', '-x', '*/.DS_Store'],
  { cwd: 'build' }
);
execFileSync('unzip', ['-tq', xpi]);
console.log(xpi);
