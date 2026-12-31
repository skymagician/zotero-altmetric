import test from 'node:test';
import assert from 'node:assert/strict';
import { Metrics } from '../src/metrics.js';

function setup(t, load) {
  const disk = { read: async () => new Map(), save() {}, async flush() {} };
  const updates = [];
  const store = new Metrics({ load, close() {} }, disk, (keys) => updates.push([...keys]));
  // Drive batches directly so tests don't have to wait for real throttling.
  store.schedule = () => {};
  t.after(() => store.stop());
  return { store, updates };
}
const ok = { status: 'ok', score: 18, counts: { twitter: 4 } };
const visible = () => true;

test('deduplicates across pane and cells, prioritizes pane, drops hidden work', async (t) => {
  const calls = [];
  const { store, updates } = setup(t, async (refs) => {
    calls.push(refs.map((r) => r.key));
    return refs.map(() => ok);
  });
  await store.init();
  store.request({ key: 'scrolled-away' }, () => false);
  store.request({ key: 'dead-window' }, () => {
    throw Error('dead object');
  });
  for (const key of 'abcdef') store.request({ key }, visible);
  store.request({ key: 'e' }, visible, { priority: true });
  assert.equal(calls.length, 0);
  await store.run();
  await store.run();
  assert.deepEqual(calls, [['e', 'a', 'b', 'c', 'd'], ['f']]);
  assert.deepEqual(updates, calls);
  assert.equal(store.pending.size, 0);
  store.request({ key: 'a' }, visible);
  assert.equal(store.pending.size, 0);
  assert.equal(store.get({ key: 'a' }).score, 18);
});

test('timeouts and missing badges preserve a previous result and allow manual retry', async (t) => {
  const ref = { key: 'doi:10.1000/test' };
  let attempt = 0;
  const { store } = setup(t, async () => {
    ++attempt;
    if (attempt === 1) throw Error('offline');
    return attempt === 2 ? [{ status: 'empty' }] : [ok];
  });
  const saved = { ...ok, score: 12, time: Date.now() - 25 * 3600000 };
  store.records.set(ref.key, saved);
  assert.ok(store.needsUpdate(ref));
  for (let n = 0; n < 2; n++) {
    store.request(ref, visible, { force: n > 0 });
    await store.run();
    assert.equal(store.get(ref).score, 12);
    assert.equal(store.get(ref).time, saved.time);
    assert.ok(store.get(ref).failedAt);
    assert.equal(store.needsUpdate(ref), false);
  }
  store.request(ref, visible, { force: true });
  await store.run();
  assert.equal(store.get(ref).score, 18);
  assert.equal(store.get(ref).failedAt, undefined);
});

test('stopping cancels pending work and prevents late writes', async (t) => {
  let finish;
  const { store, updates } = setup(t, () => new Promise((resolve) => (finish = resolve)));
  store.request({ key: 'active' }, visible);
  const flight = store.run();
  await store.stop();
  finish([ok]);
  await flight;
  store.request({ key: 'new' }, visible);
  assert.equal(store.records.size, 0);
  assert.equal(store.pending.size, 0);
  assert.deepEqual(updates, []);
});

test('empty results expire sooner than valid scores and are never scored as zero', async (t) => {
  const { store } = setup(t, async () => [{ status: 'empty' }]);
  const ref = { key: 'missing' };
  store.request(ref, visible);
  await store.run();
  assert.equal(store.get(ref).score, undefined);
  assert.equal(store.needsUpdate(ref), false);
  store.get(ref).time -= 31 * 60000;
  assert.equal(store.needsUpdate(ref), true);
});
