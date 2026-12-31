import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'));
const manifest = readJSON('manifest.json');
const { version } = manifest;
const { id, update_url, strict_min_version, strict_max_version } = manifest.applications.zotero;
const releases = 'https://github.com/skymagician/zotero-altmetric/releases';
const lock = readJSON('package-lock.json');
assert.equal(id, 'altmetric@zotero-tools.local');
assert.equal(update_url, releases + '/latest/download/updates.json');
assert.match(version, /^\d+\.\d+\.\d+$/);
assert.ok(strict_min_version && strict_max_version);
for (const pkg of [readJSON('package.json'), lock, lock.packages['']]) {
  assert.equal(pkg.version, version);
}

const artifact = 'dist/zotero-altmetric-' + version + '.xpi';
assert.deepEqual(JSON.parse(execFileSync('unzip', ['-p', artifact, 'manifest.json'])), manifest);
for (const file of ['LICENSE', 'NOTICE']) {
  assert.deepEqual(execFileSync('unzip', ['-p', artifact, file]), readFileSync(file));
}
const dir = join('dist', 'v' + version);
const path = (name) => join(dir, name);
const sha256 = (name) =>
  createHash('sha256')
    .update(readFileSync(path(name)))
    .digest('hex');
const xpi = 'zotero-altmetric.xpi';
mkdirSync(dir, { recursive: true });
copyFileSync(artifact, path(xpi));

// Discover updates through /latest, but pin the XPI to the exact release
// so a newer publication never changes the file behind this digest.
const update = {
  version,
  update_link: releases + '/download/v' + version + '/' + xpi,
  update_hash: 'sha256:' + sha256(xpi),
  applications: { zotero: { strict_min_version, strict_max_version } },
};
const feed = { addons: { [id]: { updates: [update] } } };
writeFileSync(path('updates.json'), JSON.stringify(feed, null, 2) + '\n');
const sums = [xpi, 'updates.json'].map((file) => sha256(file) + '  ' + file);
writeFileSync(path('SHA256SUMS'), sums.join('\n') + '\n');
console.log('Release files ready in ' + dir);
